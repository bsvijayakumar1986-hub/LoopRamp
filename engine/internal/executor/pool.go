// Package executor implements the core goroutine worker pool for virtual user simulation.
// It manages bounded concurrency, dynamic VUser scaling, and graceful shutdown.
package executor

import (
	"context"
	"sync"
	"sync/atomic"
	"time"

	"github.com/loop-ramp/loop-ramp/engine/internal/metrics"
	"go.uber.org/zap"
	"golang.org/x/time/rate"
)

// PoolConfig holds configuration for the worker pool.
type PoolConfig struct {
	// MaxVUsers is the absolute maximum number of concurrent virtual users.
	MaxVUsers int
	// InitialVUsers is the starting number of virtual users.
	InitialVUsers int
	// RateLimit is the maximum requests per second (0 = unlimited).
	RateLimit float64
	// GracefulShutdownTimeout is how long to wait for in-flight requests on shutdown.
	GracefulShutdownTimeout time.Duration
}

// Pool manages a bounded set of worker goroutines simulating virtual users.
// It uses a semaphore pattern to control concurrency and supports dynamic scaling.
type Pool struct {
	config    PoolConfig
	logger    *zap.Logger
	collector *metrics.Collector

	// Concurrency control
	activeWorkers atomic.Int32
	targetVUsers  atomic.Int32
	wg            sync.WaitGroup

	// Rate limiting
	limiter *rate.Limiter

	// Lifecycle
	ctx    context.Context
	cancel context.CancelFunc

	// Worker communication
	scaleChan chan int32 // Receives new target VUser count
}

// NewPool creates a new worker pool with the given configuration.
func NewPool(cfg PoolConfig, collector *metrics.Collector, logger *zap.Logger) *Pool {
	ctx, cancel := context.WithCancel(context.Background())

	var limiter *rate.Limiter
	if cfg.RateLimit > 0 {
		limiter = rate.NewLimiter(rate.Limit(cfg.RateLimit), int(cfg.RateLimit))
	} else {
		// Unlimited — use a very high limit
		limiter = rate.NewLimiter(rate.Inf, 0)
	}

	if cfg.GracefulShutdownTimeout == 0 {
		cfg.GracefulShutdownTimeout = 30 * time.Second
	}

	p := &Pool{
		config:    cfg,
		logger:    logger,
		collector: collector,
		limiter:   limiter,
		ctx:       ctx,
		cancel:    cancel,
		scaleChan: make(chan int32, 16),
	}

	p.targetVUsers.Store(int32(cfg.InitialVUsers))

	return p
}

// Start launches the worker pool and begins executing virtual users.
// It blocks until the context is cancelled or Stop is called.
func (p *Pool) Start(ctx context.Context, workFn WorkerFunc) error {
	// Merge external context with pool's internal context
	mergedCtx, mergedCancel := context.WithCancel(ctx)
	defer mergedCancel()

	// Also cancel when pool's own context is done
	go func() {
		select {
		case <-p.ctx.Done():
			mergedCancel()
		case <-mergedCtx.Done():
		}
	}()

	// Launch initial workers
	initialTarget := int(p.targetVUsers.Load())
	p.logger.Info("starting worker pool",
		zap.Int("initialVUsers", initialTarget),
		zap.Int("maxVUsers", p.config.MaxVUsers),
	)

	for i := 0; i < initialTarget; i++ {
		p.launchWorker(mergedCtx, workFn)
	}

	// Scaling loop — adjusts worker count based on scheduler signals
	for {
		select {
		case <-mergedCtx.Done():
			p.logger.Info("pool context cancelled, initiating graceful shutdown")
			p.gracefulShutdown()
			return nil
		case newTarget := <-p.scaleChan:
			p.scaleWorkers(mergedCtx, workFn, newTarget)
		}
	}
}

// Scale sets a new target VUser count. Workers will be added or removed accordingly.
func (p *Pool) Scale(target int32) {
	if target < 0 {
		target = 0
	}
	if target > int32(p.config.MaxVUsers) {
		target = int32(p.config.MaxVUsers)
	}
	p.targetVUsers.Store(target)
	p.scaleChan <- target
}

// Stop initiates a graceful shutdown of the pool.
func (p *Pool) Stop() {
	p.cancel()
}

// ActiveWorkers returns the current number of active workers.
func (p *Pool) ActiveWorkers() int32 {
	return p.activeWorkers.Load()
}

// TargetVUsers returns the current target VUser count.
func (p *Pool) TargetVUsers() int32 {
	return p.targetVUsers.Load()
}

func (p *Pool) launchWorker(ctx context.Context, workFn WorkerFunc) {
	p.wg.Add(1)
	p.activeWorkers.Add(1)
	p.collector.SetActiveVUsers(p.activeWorkers.Load())

	go func() {
		defer func() {
			p.activeWorkers.Add(-1)
			p.collector.SetActiveVUsers(p.activeWorkers.Load())
			p.wg.Done()
		}()

		p.runWorkerLoop(ctx, workFn)
	}()
}

func (p *Pool) runWorkerLoop(ctx context.Context, workFn WorkerFunc) {
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		// Check if we should scale down using atomic CAS to prevent over-termination.
		// Multiple workers may check simultaneously — only one should exit per excess worker.
		for {
			current := p.activeWorkers.Load()
			target := p.targetVUsers.Load()
			if current <= target {
				break // No need to scale down
			}
			// Attempt to claim this exit slot atomically
			if p.activeWorkers.CompareAndSwap(current, current-1) {
				// Successfully claimed — this worker exits.
				// Re-add 1 because the defer in launchWorker will also decrement.
				// Instead, we signal exit by returning; the defer handles the decrement.
				p.activeWorkers.Add(1) // Undo our CAS; let defer handle it
				return
			}
			// CAS failed — another worker exited first, re-check
		}

		// Rate limiting — blocks until a token is available
		if err := p.limiter.Wait(ctx); err != nil {
			return // Context cancelled
		}

		// Execute the work function
		workFn(ctx, p.collector)
	}
}

func (p *Pool) scaleWorkers(ctx context.Context, workFn WorkerFunc, newTarget int32) {
	current := p.activeWorkers.Load()

	if newTarget > current {
		// Scale up — launch additional workers
		toAdd := int(newTarget - current)
		p.logger.Info("scaling up", zap.Int32("from", current), zap.Int32("to", newTarget))
		for i := 0; i < toAdd; i++ {
			p.launchWorker(ctx, workFn)
		}
	} else if newTarget < current {
		// Scale down — workers will self-terminate when they detect target < active
		p.logger.Info("scaling down", zap.Int32("from", current), zap.Int32("to", newTarget))
	}
}

func (p *Pool) gracefulShutdown() {
	p.logger.Info("waiting for in-flight requests to complete",
		zap.Duration("timeout", p.config.GracefulShutdownTimeout),
	)

	done := make(chan struct{})
	go func() {
		p.wg.Wait()
		close(done)
	}()

	select {
	case <-done:
		p.logger.Info("all workers stopped gracefully")
	case <-time.After(p.config.GracefulShutdownTimeout):
		p.logger.Warn("graceful shutdown timed out, some workers may still be running")
	}
}
