// Package orchestrator coordinates the full lifecycle of a test run:
// config parsing → pool creation → scenario execution → metrics streaming → results output.
package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"os"
	"time"

	"github.com/loop-ramp/loop-ramp/engine/internal/executor"
	"github.com/loop-ramp/loop-ramp/engine/internal/httpclient"
	"github.com/loop-ramp/loop-ramp/engine/internal/metrics"
	"github.com/loop-ramp/loop-ramp/engine/internal/server"
	"github.com/loop-ramp/loop-ramp/engine/pkg/config"
	"go.uber.org/zap"
)

// RunConfig holds the parameters for a test run.
type RunConfig struct {
	ConfigPath  string
	MetricsPort int
	OutputPath  string
}

// Run executes a complete test run: parse config, start SSE server, run load, write results.
func Run(ctx context.Context, cfg RunConfig, logger *zap.Logger) error {
	// 1. Parse and validate the test plan
	logger.Info("parsing test plan", zap.String("path", cfg.ConfigPath))
	plan, err := config.ParseFile(cfg.ConfigPath)
	if err != nil {
		return fmt.Errorf("config parse error: %w", err)
	}
	logger.Info("test plan loaded",
		zap.String("name", plan.Name),
		zap.Int("scenarios", len(plan.Scenarios)),
		zap.Int("stages", len(plan.LoadProfile.Stages)),
	)

	// 2. Create the metrics collector
	collector := metrics.NewCollector()
	runStartTime := time.Now()

	// 3. Start the SSE metrics server in background (skip if port is 0 — CI mode)
	sseCtx, sseCancel := context.WithCancel(ctx)
	defer sseCancel()

	if cfg.MetricsPort > 0 {
		sseServer := server.NewSSEServer(cfg.MetricsPort, collector, logger)
		sseErrChan := make(chan error, 1)
		go func() {
			if err := sseServer.Start(sseCtx); err != nil {
				sseErrChan <- err
			}
		}()
		_ = sseErrChan // Consumed by context cancellation

		// Give the SSE server a moment to start
		time.Sleep(100 * time.Millisecond)
	}

	// 4. Create the HTTP client
	timeout := 30000
	if plan.Target.Timeout > 0 {
		timeout = plan.Target.Timeout
	}
	httpClient := httpclient.NewClient(&httpclient.Config{
		TimeoutMs:           timeout,
		TLSSkipVerify:       !plan.Target.TLSVerify,
		FollowRedirects:     true,
		MaxRedirects:        10,
		MaxIdleConns:        10000,
		MaxIdleConnsPerHost: 10000,
		KeepAliveTimeout:    90 * time.Second,
	})
	defer httpclient.CloseIdleConnections(httpClient)

	// 5. Build scenarios from config
	scenarios := buildScenariosFromPlan(plan)
	logger.Info("scenarios built", zap.Int("count", len(scenarios)))

	// 6. Parse load profile stages
	stages, totalDuration, err := parseStages(plan.LoadProfile.Stages)
	if err != nil {
		return fmt.Errorf("load profile error: %w", err)
	}
	logger.Info("load profile parsed",
		zap.Duration("totalDuration", totalDuration),
		zap.Int("stages", len(stages)),
	)

	// 7. Determine max VUsers from stages
	var maxVUsers int
	for _, s := range stages {
		if int(s.Target) > maxVUsers {
			maxVUsers = int(s.Target)
		}
	}
	if maxVUsers == 0 {
		maxVUsers = 100
	}

	// 8. Create the worker pool
	initialVUsers := 0
	if len(stages) > 0 {
		// For ramp-up, start at 0; for constant, start at target
		if plan.LoadProfile.Type == "constant" {
			initialVUsers = int(stages[0].Target)
		}
	}

	pool := executor.NewPool(executor.PoolConfig{
		MaxVUsers:               maxVUsers,
		InitialVUsers:           initialVUsers,
		RateLimit:               0, // Unlimited by default
		GracefulShutdownTimeout: 10 * time.Second,
	}, collector, logger)

	// 9. Create the work function that each VUser executes
	workFn := createWorkFunction(httpClient, scenarios, collector)

	// 10. Create and start the scheduler
	profile := executor.LoadProfile{
		Type:   executor.LoadProfileType(plan.LoadProfile.Type),
		Stages: stages,
	}
	scheduler := executor.NewScheduler(profile, pool, logger)

	// 11. Create a context that cancels after total duration
	runCtx, runCancel := context.WithTimeout(ctx, totalDuration+5*time.Second)
	defer runCancel()

	// 12. Start the pool in background
	poolDone := make(chan error, 1)
	go func() {
		poolDone <- pool.Start(runCtx, workFn)
	}()

	// 13. Run the scheduler (blocks until all stages complete or context cancelled)
	logger.Info("test run starting",
		zap.String("target", plan.Target.BaseURL),
		zap.Int("maxVUsers", maxVUsers),
		zap.Duration("duration", totalDuration),
	)

	schedErr := scheduler.Run(runCtx)
	if schedErr != nil && schedErr != context.Canceled && schedErr != context.DeadlineExceeded {
		logger.Error("scheduler error", zap.Error(schedErr))
	}

	// 14. Stop the pool gracefully
	logger.Info("scheduler complete, stopping pool")
	pool.Stop()
	<-poolDone

	// 15. Collect final snapshot
	finalSnapshot := collector.Snapshot()
	logger.Info("test run complete",
		zap.Int64("totalRequests", finalSnapshot.TotalRequests),
		zap.Int64("totalErrors", finalSnapshot.TotalErrors),
		zap.Float64("rps", finalSnapshot.RPS),
		zap.Float64("p95Ms", finalSnapshot.P95Ms),
		zap.Float64("errorRate", finalSnapshot.ErrorRate),
	)

	// 16. Write results if output path specified
	if cfg.OutputPath != "" {
		if err := writeResults(cfg.OutputPath, plan, finalSnapshot, collector, runStartTime); err != nil {
			logger.Error("failed to write results", zap.Error(err))
		} else {
			logger.Info("results written", zap.String("path", cfg.OutputPath))
		}
	}

	// 17. Evaluate thresholds and determine exit code
	if plan.Thresholds != nil {
		passed := evaluateThresholds(plan.Thresholds, finalSnapshot)
		if !passed {
			return fmt.Errorf("threshold breach detected")
		}
	}

	// 18. Stop SSE server
	sseCancel()

	return nil
}

func createWorkFunction(client *http.Client, scenarios []executor.ScenarioConfig, collector *metrics.Collector) executor.WorkerFunc {
	// Pre-compute cumulative weights for weighted random selection
	totalWeight := 0
	for _, s := range scenarios {
		totalWeight += s.Weight
	}

	return func(ctx context.Context, col *metrics.Collector) {
		// Select a scenario based on weight
		scenario := selectScenario(scenarios, totalWeight)

		// Execute all steps in the scenario
		for _, step := range scenario.Steps {
			select {
			case <-ctx.Done():
				return
			default:
			}

			stepCopy := step
			executor.ExecuteStep(ctx, client, &stepCopy, col)

			// Apply think time between steps
			applyThinkTime(ctx, scenario.ThinkTime)
		}
	}
}

func selectScenario(scenarios []executor.ScenarioConfig, totalWeight int) executor.ScenarioConfig {
	if len(scenarios) == 1 {
		return scenarios[0]
	}

	r := rand.Intn(totalWeight)
	cumulative := 0
	for _, s := range scenarios {
		cumulative += s.Weight
		if r < cumulative {
			return s
		}
	}
	return scenarios[len(scenarios)-1]
}

func applyThinkTime(ctx context.Context, tt executor.ThinkTimeConfig) {
	var delayMs int

	switch tt.Type {
	case "fixed":
		delayMs = tt.Value
	case "random":
		if tt.Max > tt.Min {
			delayMs = tt.Min + rand.Intn(tt.Max-tt.Min)
		} else {
			delayMs = tt.Min
		}
	case "gaussian":
		delayMs = int(rand.NormFloat64()*tt.Stddev + tt.Mean)
		if delayMs < 0 {
			delayMs = 0
		}
	default:
		return
	}

	if delayMs <= 0 {
		return
	}

	timer := time.NewTimer(time.Duration(delayMs) * time.Millisecond)
	defer timer.Stop()

	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}

func buildScenariosFromPlan(plan *config.TestPlan) []executor.ScenarioConfig {
	var rawScenarios []executor.RawScenario

	for _, s := range plan.Scenarios {
		raw := executor.RawScenario{
			Name:   s.Name,
			Weight: s.Weight,
		}

		if s.ThinkTime != nil {
			raw.ThinkTimeType = s.ThinkTime.Type
			raw.ThinkTimeValue = s.ThinkTime.Value
			raw.ThinkTimeMin = s.ThinkTime.Min
			raw.ThinkTimeMax = s.ThinkTime.Max
			raw.ThinkTimeMean = s.ThinkTime.Mean
			raw.ThinkTimeStddev = s.ThinkTime.Stddev
		}

		for _, step := range s.Steps {
			rawStep := executor.RawStep{
				Name:    step.Name,
				Method:  step.Method,
				Path:    step.Path,
				Headers: step.Headers,
			}
			if step.Body != nil {
				switch step.Body.Type {
				case "raw":
					rawStep.Body = []byte(step.Body.Content)
				case "template":
					rawStep.Body = []byte(step.Body.Template)
				}
			}
			raw.Steps = append(raw.Steps, rawStep)
		}

		rawScenarios = append(rawScenarios, raw)
	}

	defaultHeaders := plan.Target.DefaultHeaders
	if defaultHeaders == nil {
		defaultHeaders = make(map[string]string)
	}

	return executor.BuildScenarios(plan.Target.BaseURL, defaultHeaders, rawScenarios)
}

func parseStages(configStages []config.Stage) ([]executor.Stage, time.Duration, error) {
	var stages []executor.Stage
	var totalDuration time.Duration

	for i, cs := range configStages {
		d, err := executor.ParseDuration(cs.Duration)
		if err != nil {
			return nil, 0, fmt.Errorf("stage %d: %w", i, err)
		}
		stages = append(stages, executor.Stage{
			Duration: d,
			Target:   int32(cs.Target),
		})
		totalDuration += d
	}

	return stages, totalDuration, nil
}

// ResultsOutput is the JSON structure written to the output file.
type ResultsOutput struct {
	TestName       string             `json:"testName"`
	Status         string             `json:"status"`
	StartedAt      string             `json:"startedAt"`
	CompletedAt    string             `json:"completedAt"`
	TotalRequests  int64              `json:"totalRequests"`
	TotalErrors    int64              `json:"totalErrors"`
	ErrorRate      float64            `json:"errorRate"`
	RPS            float64            `json:"rps"`
	Latency        LatencyResult      `json:"latency"`
	BytesReceived  int64              `json:"bytesReceived"`
	ErrorBreakdown map[string]int64   `json:"errorBreakdown"`
	Thresholds     []ThresholdResult  `json:"thresholds,omitempty"`
}

// LatencyResult holds percentile latency values.
type LatencyResult struct {
	P50Ms  float64 `json:"p50Ms"`
	P75Ms  float64 `json:"p75Ms"`
	P90Ms  float64 `json:"p90Ms"`
	P95Ms  float64 `json:"p95Ms"`
	P99Ms  float64 `json:"p99Ms"`
	P999Ms float64 `json:"p999Ms"`
}

// ThresholdResult records whether a threshold was met.
type ThresholdResult struct {
	Metric   string  `json:"metric"`
	Operator string  `json:"operator"`
	Expected float64 `json:"expected"`
	Actual   float64 `json:"actual"`
	Passed   bool    `json:"passed"`
}

func writeResults(path string, plan *config.TestPlan, snapshot *metrics.Snapshot, collector *metrics.Collector, startTime time.Time) error {
	output := ResultsOutput{
		TestName:      plan.Name,
		Status:        "completed",
		StartedAt:     startTime.Format(time.RFC3339),
		CompletedAt:   time.Now().Format(time.RFC3339),
		TotalRequests: snapshot.TotalRequests,
		TotalErrors:   snapshot.TotalErrors,
		ErrorRate:     snapshot.ErrorRate,
		RPS:           snapshot.RPS,
		Latency: LatencyResult{
			P50Ms:  snapshot.P50Ms,
			P75Ms:  snapshot.P75Ms,
			P90Ms:  snapshot.P90Ms,
			P95Ms:  snapshot.P95Ms,
			P99Ms:  snapshot.P99Ms,
			P999Ms: snapshot.P999Ms,
		},
		BytesReceived:  snapshot.TotalBytesReceived,
		ErrorBreakdown: collector.ErrorBreakdown(),
	}

	data, err := json.MarshalIndent(output, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal results: %w", err)
	}

	if err := os.WriteFile(path, data, 0644); err != nil {
		return fmt.Errorf("failed to write results file: %w", err)
	}

	return nil
}

func evaluateThresholds(thresholds *config.Thresholds, snapshot *metrics.Snapshot) bool {
	allPassed := true

	if thresholds.ErrorRate != nil {
		if !evaluateThreshold(thresholds.ErrorRate.Operator, snapshot.ErrorRate, thresholds.ErrorRate.Value) {
			allPassed = false
		}
	}

	if thresholds.P95ResponseTime != nil {
		if !evaluateThreshold(thresholds.P95ResponseTime.Operator, snapshot.P95Ms, thresholds.P95ResponseTime.Value) {
			allPassed = false
		}
	}

	if thresholds.P99ResponseTime != nil {
		if !evaluateThreshold(thresholds.P99ResponseTime.Operator, snapshot.P99Ms, thresholds.P99ResponseTime.Value) {
			allPassed = false
		}
	}

	return allPassed
}

func evaluateThreshold(operator string, actual, expected float64) bool {
	switch operator {
	case "lt":
		return actual < expected
	case "lte":
		return actual <= expected
	case "gt":
		return actual > expected
	case "gte":
		return actual >= expected
	default:
		return true
	}
}
