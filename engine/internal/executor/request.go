package executor

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/loop-ramp/loop-ramp/engine/internal/metrics"
)

// StepConfig holds the configuration for a single HTTP request step.
type StepConfig struct {
	Name    string
	Method  string
	URL     string // Full URL (baseURL + path)
	Headers map[string]string
	Body    []byte
}

// ScenarioConfig holds the configuration for a scenario (group of steps).
type ScenarioConfig struct {
	Name      string
	Weight    int
	Steps     []StepConfig
	ThinkTime ThinkTimeConfig
}

// ThinkTimeConfig defines pause behaviour between requests.
type ThinkTimeConfig struct {
	Type   string  // "fixed", "random", "gaussian"
	Value  int     // milliseconds (for fixed)
	Min    int     // milliseconds (for random)
	Max    int     // milliseconds (for random)
	Mean   float64 // milliseconds (for gaussian)
	Stddev float64 // milliseconds (for gaussian)
}

// ExecuteStep performs a single HTTP request and records the result.
// This is the hot-path function called by every VUser on every iteration.
func ExecuteStep(ctx context.Context, client *http.Client, step *StepConfig, collector *metrics.Collector) error {
	// Acquire a request context from the pool to reduce GC pressure
	rc := AcquireRequestContext()
	defer ReleaseRequestContext(rc)

	// Build the request
	var bodyReader io.Reader
	if len(step.Body) > 0 {
		bodyReader = bytes.NewReader(step.Body)
	}

	req, err := http.NewRequestWithContext(ctx, step.Method, step.URL, bodyReader)
	if err != nil {
		collector.Record(&metrics.RequestResult{
			Error:     fmt.Errorf("request creation failed: %w", err),
			Timestamp: time.Now(),
		})
		return err
	}

	// Set headers
	for k, v := range step.Headers {
		req.Header.Set(k, v)
	}

	// Execute the request and measure latency
	start := time.Now()
	resp, err := client.Do(req)
	latency := time.Since(start)

	if err != nil {
		collector.Record(&metrics.RequestResult{
			LatencyMicroseconds: latency.Microseconds(),
			Error:               err,
			Timestamp:           time.Now(),
		})
		return err
	}

	// Read and discard the response body to allow connection reuse
	// This is critical for keep-alive to work properly
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20)) // Cap at 1MB
	resp.Body.Close()

	// Record the result
	collector.Record(&metrics.RequestResult{
		LatencyMicroseconds: latency.Microseconds(),
		StatusCode:          resp.StatusCode,
		ResponseBytes:       int64(len(bodyBytes)),
		Timestamp:           time.Now(),
	})

	return nil
}

// BuildScenarios converts parsed config scenarios into executor-ready ScenarioConfigs.
func BuildScenarios(baseURL string, defaultHeaders map[string]string, scenarios []RawScenario) []ScenarioConfig {
	var configs []ScenarioConfig

	for _, s := range scenarios {
		sc := ScenarioConfig{
			Name:   s.Name,
			Weight: s.Weight,
			ThinkTime: ThinkTimeConfig{
				Type:   s.ThinkTimeType,
				Value:  s.ThinkTimeValue,
				Min:    s.ThinkTimeMin,
				Max:    s.ThinkTimeMax,
				Mean:   s.ThinkTimeMean,
				Stddev: s.ThinkTimeStddev,
			},
		}

		for _, step := range s.Steps {
			url := baseURL
			if strings.HasPrefix(step.Path, "/") {
				url = strings.TrimRight(baseURL, "/") + step.Path
			} else {
				url = strings.TrimRight(baseURL, "/") + "/" + step.Path
			}

			// Merge default headers with step-specific headers
			headers := make(map[string]string, len(defaultHeaders)+len(step.Headers))
			for k, v := range defaultHeaders {
				headers[k] = v
			}
			for k, v := range step.Headers {
				headers[k] = v
			}

			sc.Steps = append(sc.Steps, StepConfig{
				Name:    step.Name,
				Method:  step.Method,
				URL:     url,
				Headers: headers,
				Body:    step.Body,
			})
		}

		configs = append(configs, sc)
	}

	return configs
}

// RawScenario is an intermediate representation from config parsing.
type RawScenario struct {
	Name            string
	Weight          int
	ThinkTimeType   string
	ThinkTimeValue  int
	ThinkTimeMin    int
	ThinkTimeMax    int
	ThinkTimeMean   float64
	ThinkTimeStddev float64
	Steps           []RawStep
}

// RawStep is an intermediate representation of a test step from config.
type RawStep struct {
	Name    string
	Method  string
	Path    string
	Headers map[string]string
	Body    []byte
}
