package executor

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"go.uber.org/zap"
)

// LoadProfileType defines the type of load profile.
type LoadProfileType string

const (
	LoadProfileConstant LoadProfileType = "constant"
	LoadProfileRampUp   LoadProfileType = "ramp_up"
	LoadProfileStepUp   LoadProfileType = "step_up"
	LoadProfileSpike    LoadProfileType = "spike"
	LoadProfileCustom   LoadProfileType = "custom"
)

// Stage represents a single stage in a load profile.
type Stage struct {
	Duration time.Duration
	Target   int32
}

// LoadProfile defines how VUser count changes over time.
type LoadProfile struct {
	Type   LoadProfileType
	Stages []Stage
}

// Scheduler manages the progression of load profile stages over time.
// It signals the pool to scale up/down according to the configured profile.
type Scheduler struct {
	profile LoadProfile
	pool    *Pool
	logger  *zap.Logger
}

// NewScheduler creates a new scheduler for the given load profile.
func NewScheduler(profile LoadProfile, pool *Pool, logger *zap.Logger) *Scheduler {
	return &Scheduler{
		profile: profile,
		pool:    pool,
		logger:  logger,
	}
}

// Run executes the load profile schedule. It blocks until all stages complete
// or the context is cancelled.
func (s *Scheduler) Run(ctx context.Context) error {
	s.logger.Info("scheduler starting",
		zap.String("profileType", string(s.profile.Type)),
		zap.Int("stages", len(s.profile.Stages)),
	)

	for i, stage := range s.profile.Stages {
		select {
		case <-ctx.Done():
			s.logger.Info("scheduler cancelled during stage", zap.Int("stage", i))
			return ctx.Err()
		default:
		}

		s.logger.Info("entering stage",
			zap.Int("stage", i+1),
			zap.Duration("duration", stage.Duration),
			zap.Int32("targetVUsers", stage.Target),
		)

		if err := s.executeStage(ctx, i, stage); err != nil {
			return err
		}
	}

	s.logger.Info("all stages completed")
	return nil
}

// TotalDuration returns the total duration of all stages combined.
func (s *Scheduler) TotalDuration() time.Duration {
	var total time.Duration
	for _, stage := range s.profile.Stages {
		total += stage.Duration
	}
	return total
}

func (s *Scheduler) executeStage(ctx context.Context, stageIndex int, stage Stage) error {
	startVUsers := s.pool.TargetVUsers()
	targetVUsers := stage.Target

	if startVUsers == targetVUsers {
		// Constant stage — just wait for the duration
		return s.waitDuration(ctx, stage.Duration)
	}

	// Ramp stage — linearly interpolate VUser count over the duration
	// Update every 100ms for smooth ramping
	tickInterval := 100 * time.Millisecond
	totalTicks := int(stage.Duration / tickInterval)
	if totalTicks == 0 {
		totalTicks = 1
	}

	ticker := time.NewTicker(tickInterval)
	defer ticker.Stop()

	tickCount := 0
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			tickCount++
			progress := float64(tickCount) / float64(totalTicks)
			if progress > 1.0 {
				progress = 1.0
			}

			// Linear interpolation
			current := int32(float64(startVUsers) + progress*float64(targetVUsers-startVUsers))
			s.pool.Scale(current)

			if tickCount >= totalTicks {
				// Ensure we hit the exact target
				s.pool.Scale(targetVUsers)
				return nil
			}
		}
	}
}

func (s *Scheduler) waitDuration(ctx context.Context, d time.Duration) error {
	timer := time.NewTimer(d)
	defer timer.Stop()

	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// ParseDuration parses a duration string like "5m", "30s", "1h", "2m30s".
func ParseDuration(s string) (time.Duration, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, fmt.Errorf("empty duration string")
	}

	// Try standard Go duration parsing first
	if d, err := time.ParseDuration(s); err == nil {
		return d, nil
	}

	// Handle shorthand: "5m" → "5m0s", "30s", "1h"
	// Check if it's a simple number+unit format
	var numStr string
	var unit string
	for i, c := range s {
		if c >= '0' && c <= '9' || c == '.' {
			numStr = s[:i+1]
		} else {
			numStr = s[:i]
			unit = s[i:]
			break
		}
	}

	if numStr == "" {
		return 0, fmt.Errorf("invalid duration: %s", s)
	}

	num, err := strconv.ParseFloat(numStr, 64)
	if err != nil {
		return 0, fmt.Errorf("invalid duration number: %s", numStr)
	}

	switch strings.ToLower(strings.TrimSpace(unit)) {
	case "ms":
		return time.Duration(num * float64(time.Millisecond)), nil
	case "s":
		return time.Duration(num * float64(time.Second)), nil
	case "m":
		return time.Duration(num * float64(time.Minute)), nil
	case "h":
		return time.Duration(num * float64(time.Hour)), nil
	default:
		return 0, fmt.Errorf("unknown duration unit: %s", unit)
	}
}
