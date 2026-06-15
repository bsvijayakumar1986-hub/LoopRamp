package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"go.uber.org/zap"
)

func TestRun_EndToEnd(t *testing.T) {
	// Create a local test HTTP server
	requestCount := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestCount++
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		fmt.Fprintf(w, `{"status":"ok","request":%d}`, requestCount)
	}))
	defer server.Close()

	// Create a temporary test plan
	plan := fmt.Sprintf(`{
		"version": "1.0",
		"id": "test-integration-0001",
		"name": "Integration Test",
		"target": {
			"baseUrl": "%s",
			"defaultHeaders": {"Accept": "application/json"},
			"tlsVerify": false,
			"timeout": 5000
		},
		"loadProfile": {
			"type": "constant",
			"stages": [{"duration": "2s", "target": 3}]
		},
		"scenarios": [{
			"name": "GET /",
			"weight": 100,
			"thinkTime": {"type": "fixed", "value": 100},
			"steps": [{
				"name": "GET root",
				"method": "GET",
				"path": "/"
			}]
		}],
		"thresholds": {
			"errorRate": {"operator": "lt", "value": 0.01},
			"p95ResponseTime": {"operator": "lt", "value": 5000}
		}
	}`, server.URL)

	// Write plan to temp file
	tmpDir := t.TempDir()
	configPath := filepath.Join(tmpDir, "test-plan.json")
	if err := os.WriteFile(configPath, []byte(plan), 0644); err != nil {
		t.Fatalf("failed to write test plan: %v", err)
	}

	outputPath := filepath.Join(tmpDir, "results.json")

	// Run the test
	logger := zap.NewNop()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	err := Run(ctx, RunConfig{
		ConfigPath:  configPath,
		MetricsPort: 17700, // Use a non-standard port to avoid conflicts
		OutputPath:  outputPath,
	}, logger)

	if err != nil {
		t.Fatalf("Run() returned error: %v", err)
	}

	// Verify results file was written
	resultsData, err := os.ReadFile(outputPath)
	if err != nil {
		t.Fatalf("failed to read results: %v", err)
	}

	var results ResultsOutput
	if err := json.Unmarshal(resultsData, &results); err != nil {
		t.Fatalf("failed to parse results JSON: %v", err)
	}

	// Verify results are sensible
	if results.TestName != "Integration Test" {
		t.Errorf("expected test name 'Integration Test', got %q", results.TestName)
	}

	if results.TotalRequests == 0 {
		t.Error("expected at least 1 request, got 0")
	}

	if results.TotalErrors != 0 {
		t.Errorf("expected 0 errors against local server, got %d", results.TotalErrors)
	}

	if results.ErrorRate != 0 {
		t.Errorf("expected 0 error rate, got %f", results.ErrorRate)
	}

	if results.RPS <= 0 {
		t.Errorf("expected positive RPS, got %f", results.RPS)
	}

	if results.Latency.P50Ms <= 0 {
		t.Errorf("expected positive P50 latency, got %f", results.Latency.P50Ms)
	}

	// The local server should respond in under 100ms
	if results.Latency.P95Ms > 1000 {
		t.Errorf("P95 latency too high for local server: %fms", results.Latency.P95Ms)
	}

	t.Logf("Integration test passed: %d requests, %.1f RPS, P95=%.1fms, errors=%d",
		results.TotalRequests, results.RPS, results.Latency.P95Ms, results.TotalErrors)
}

func TestRun_InvalidConfig(t *testing.T) {
	logger := zap.NewNop()
	ctx := context.Background()

	err := Run(ctx, RunConfig{
		ConfigPath:  "/nonexistent/path.json",
		MetricsPort: 17701,
	}, logger)

	if err == nil {
		t.Fatal("expected error for nonexistent config file")
	}
}

func TestRun_ThresholdBreach(t *testing.T) {
	// Create a server that always returns 500
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		fmt.Fprint(w, "error")
	}))
	defer server.Close()

	plan := fmt.Sprintf(`{
		"version": "1.0",
		"id": "test-threshold-breach",
		"name": "Threshold Breach Test",
		"target": {
			"baseUrl": "%s",
			"tlsVerify": false,
			"timeout": 5000
		},
		"loadProfile": {
			"type": "constant",
			"stages": [{"duration": "2s", "target": 2}]
		},
		"scenarios": [{
			"name": "GET errors",
			"weight": 100,
			"thinkTime": {"type": "fixed", "value": 100},
			"steps": [{
				"name": "GET /",
				"method": "GET",
				"path": "/"
			}]
		}],
		"thresholds": {
			"errorRate": {"operator": "lt", "value": 0.01}
		}
	}`, server.URL)

	tmpDir := t.TempDir()
	configPath := filepath.Join(tmpDir, "test-plan.json")
	os.WriteFile(configPath, []byte(plan), 0644)

	logger := zap.NewNop()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	err := Run(ctx, RunConfig{
		ConfigPath:  configPath,
		MetricsPort: 17702,
	}, logger)

	if err == nil {
		t.Fatal("expected threshold breach error, got nil")
	}

	if err.Error() != "threshold breach detected" {
		t.Errorf("expected 'threshold breach detected', got %q", err.Error())
	}
}
