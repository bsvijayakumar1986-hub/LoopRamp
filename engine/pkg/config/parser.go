package config

import (
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"strings"
)

// ParseFile reads and validates a test plan from a JSON file.
func ParseFile(path string) (*TestPlan, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read config file: %w", err)
	}

	return Parse(data)
}

// Parse validates and parses a test plan from JSON bytes.
func Parse(data []byte) (*TestPlan, error) {
	var plan TestPlan
	if err := json.Unmarshal(data, &plan); err != nil {
		return nil, fmt.Errorf("invalid JSON: %w", err)
	}

	if err := Validate(&plan); err != nil {
		return nil, err
	}

	return &plan, nil
}

// Validate performs comprehensive validation of a test plan.
// Returns a descriptive error if any validation rule is violated.
func Validate(plan *TestPlan) error {
	if plan.Version != "1.0" {
		return fmt.Errorf("unsupported version: %q (expected \"1.0\")", plan.Version)
	}

	if strings.TrimSpace(plan.ID) == "" {
		return fmt.Errorf("test plan ID is required")
	}

	if strings.TrimSpace(plan.Name) == "" {
		return fmt.Errorf("test plan name is required")
	}

	if len(plan.Name) > 256 {
		return fmt.Errorf("test plan name exceeds 256 characters")
	}

	// Validate target
	if err := validateTarget(&plan.Target); err != nil {
		return fmt.Errorf("target: %w", err)
	}

	// Validate load profile
	if err := validateLoadProfile(&plan.LoadProfile); err != nil {
		return fmt.Errorf("loadProfile: %w", err)
	}

	// Validate scenarios
	if len(plan.Scenarios) == 0 {
		return fmt.Errorf("at least one scenario is required")
	}
	if len(plan.Scenarios) > 50 {
		return fmt.Errorf("maximum 50 scenarios allowed")
	}

	for i, scenario := range plan.Scenarios {
		if err := validateScenario(&scenario); err != nil {
			return fmt.Errorf("scenario[%d] (%s): %w", i, scenario.Name, err)
		}
	}

	// Validate thresholds
	if plan.Thresholds != nil {
		if err := validateThresholds(plan.Thresholds); err != nil {
			return fmt.Errorf("thresholds: %w", err)
		}
	}

	return nil
}

func validateTarget(t *Target) error {
	if strings.TrimSpace(t.BaseURL) == "" {
		return fmt.Errorf("baseUrl is required")
	}

	parsed, err := url.Parse(t.BaseURL)
	if err != nil {
		return fmt.Errorf("invalid baseUrl: %w", err)
	}

	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return fmt.Errorf("baseUrl must use http or https scheme")
	}

	if parsed.Host == "" {
		return fmt.Errorf("baseUrl must include a host")
	}

	if t.Timeout < 0 {
		return fmt.Errorf("timeout must be non-negative")
	}

	return nil
}

func validateLoadProfile(lp *LoadProfile) error {
	validTypes := map[string]bool{
		"constant": true,
		"ramp_up":  true,
		"step_up":  true,
		"spike":    true,
		"custom":   true,
	}

	if !validTypes[lp.Type] {
		return fmt.Errorf("invalid type %q (must be one of: constant, ramp_up, step_up, spike, custom)", lp.Type)
	}

	if len(lp.Stages) == 0 {
		return fmt.Errorf("at least one stage is required")
	}

	if len(lp.Stages) > 50 {
		return fmt.Errorf("maximum 50 stages allowed")
	}

	for i, stage := range lp.Stages {
		if strings.TrimSpace(stage.Duration) == "" {
			return fmt.Errorf("stage[%d]: duration is required", i)
		}
		if stage.Target < 0 {
			return fmt.Errorf("stage[%d]: target must be non-negative", i)
		}
		if stage.Target > 100_000 {
			return fmt.Errorf("stage[%d]: target exceeds maximum of 100,000 VUsers", i)
		}
	}

	return nil
}

func validateScenario(s *Scenario) error {
	if strings.TrimSpace(s.Name) == "" {
		return fmt.Errorf("name is required")
	}

	if len(s.Name) > 256 {
		return fmt.Errorf("name exceeds 256 characters")
	}

	if s.Weight < 1 || s.Weight > 100 {
		return fmt.Errorf("weight must be between 1 and 100")
	}

	if len(s.Steps) == 0 {
		return fmt.Errorf("at least one step is required")
	}

	if len(s.Steps) > 100 {
		return fmt.Errorf("maximum 100 steps per scenario")
	}

	validMethods := map[string]bool{
		"GET": true, "POST": true, "PUT": true, "PATCH": true,
		"DELETE": true, "HEAD": true, "OPTIONS": true,
	}

	for i, step := range s.Steps {
		if strings.TrimSpace(step.Name) == "" {
			return fmt.Errorf("step[%d]: name is required", i)
		}
		if !validMethods[step.Method] {
			return fmt.Errorf("step[%d]: invalid method %q", i, step.Method)
		}
		if strings.TrimSpace(step.Path) == "" {
			return fmt.Errorf("step[%d]: path is required", i)
		}
	}

	return nil
}

func validateThresholds(t *Thresholds) error {
	validOperators := map[string]bool{
		"lt": true, "lte": true, "gt": true, "gte": true,
	}

	checkThreshold := func(name string, th *Threshold) error {
		if th == nil {
			return nil
		}
		if !validOperators[th.Operator] {
			return fmt.Errorf("%s: invalid operator %q", name, th.Operator)
		}
		return nil
	}

	if err := checkThreshold("errorRate", t.ErrorRate); err != nil {
		return err
	}
	if err := checkThreshold("p95ResponseTime", t.P95ResponseTime); err != nil {
		return err
	}
	if err := checkThreshold("p99ResponseTime", t.P99ResponseTime); err != nil {
		return err
	}
	if err := checkThreshold("minRps", t.MinRPS); err != nil {
		return err
	}

	return nil
}
