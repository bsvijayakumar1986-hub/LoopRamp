// Package main is the entry point for the Loop Ramp execution engine.
// It provides both CLI and daemon modes for performance test execution.
//
// Exit codes:
//   0 — Test passed (all thresholds met)
//   1 — Test failed (threshold breach or runtime error)
//   2 — Usage error (invalid arguments, missing config)
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/loop-ramp/loop-ramp/engine/internal/orchestrator"
	"github.com/loop-ramp/loop-ramp/engine/pkg/config"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

const (
	// Version is the current engine version.
	Version = "0.1.0"

	// DefaultMetricsPort is the default port for the SSE metrics server.
	DefaultMetricsPort = 7700
)

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(2)
	}

	command := os.Args[1]

	// Version doesn't need a logger
	if command == "version" || command == "--version" || command == "-v" {
		fmt.Printf("Loop Ramp Engine v%s\n", Version)
		return
	}
	if command == "help" || command == "--help" || command == "-h" {
		printUsage()
		return
	}

	// Set up context with signal handling for graceful shutdown
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)
	go func() {
		sig := <-sigChan
		fmt.Fprintf(os.Stderr, "\nReceived %s, shutting down gracefully...\n", sig)
		cancel()
	}()

	var err error
	switch command {
	case "run":
		err = runCommand(ctx, os.Args[2:])
	case "validate":
		err = validateCommand(os.Args[2:])
	case "report":
		err = reportCommand(os.Args[2:])
	default:
		fmt.Fprintf(os.Stderr, "unknown command: %s\n\n", command)
		printUsage()
		os.Exit(2)
	}

	if err != nil {
		fmt.Fprintf(os.Stderr, "Error: %s\n", err)
		os.Exit(1)
	}
}

func runCommand(ctx context.Context, args []string) error {
	var configPath string
	var metricsPort int = DefaultMetricsPort
	var outputPath string
	var quiet bool
	var noMetrics bool

	for i := 0; i < len(args); i++ {
		switch args[i] {
		case "--config", "-c":
			if i+1 >= len(args) {
				return fmt.Errorf("--config requires a file path argument")
			}
			i++
			configPath = args[i]
		case "--metrics-port":
			if i+1 >= len(args) {
				return fmt.Errorf("--metrics-port requires a port number")
			}
			i++
			if _, err := fmt.Sscanf(args[i], "%d", &metricsPort); err != nil {
				return fmt.Errorf("invalid metrics port: %s", args[i])
			}
			if metricsPort < 1024 || metricsPort > 65535 {
				return fmt.Errorf("metrics port must be between 1024 and 65535")
			}
		case "--output", "-o":
			if i+1 >= len(args) {
				return fmt.Errorf("--output requires a file path argument")
			}
			i++
			outputPath = args[i]
		case "--quiet", "-q":
			quiet = true
		case "--no-metrics":
			noMetrics = true
		default:
			return fmt.Errorf("unknown argument: %s\nRun 'loopramp help' for usage", args[i])
		}
	}

	if configPath == "" {
		return fmt.Errorf("--config is required\nUsage: loopramp run --config <path>")
	}

	// Initialize logger based on quiet mode
	var logger *zap.Logger
	if quiet {
		logger = zap.NewNop()
	} else {
		logger = initLogger()
		defer func() { _ = logger.Sync() }()
	}

	// In CI mode (no-metrics), disable the SSE server
	if noMetrics {
		metricsPort = 0
	}

	logger.Info("starting test run",
		zap.String("config", configPath),
		zap.Int("metricsPort", metricsPort),
		zap.String("output", outputPath),
	)

	err := orchestrator.Run(ctx, orchestrator.RunConfig{
		ConfigPath:  configPath,
		MetricsPort: metricsPort,
		OutputPath:  outputPath,
	}, logger)

	if err != nil {
		if !quiet {
			logger.Error("test run failed", zap.Error(err))
		}
		return err
	}

	if !quiet {
		fmt.Println("✓ Test completed successfully — all thresholds passed")
	}
	return nil
}

func validateCommand(args []string) error {
	var configPath string

	for i := 0; i < len(args); i++ {
		switch args[i] {
		case "--config", "-c":
			if i+1 >= len(args) {
				return fmt.Errorf("--config requires a file path argument")
			}
			i++
			configPath = args[i]
		default:
			return fmt.Errorf("unknown argument: %s", args[i])
		}
	}

	if configPath == "" {
		return fmt.Errorf("--config is required\nUsage: loopramp validate --config <path>")
	}

	plan, err := config.ParseFile(configPath)
	if err != nil {
		return fmt.Errorf("validation failed: %w", err)
	}

	fmt.Printf("✓ Test plan is valid: %s\n", configPath)
	fmt.Printf("  Name:      %s\n", plan.Name)
	fmt.Printf("  Target:    %s\n", plan.Target.BaseURL)
	fmt.Printf("  Scenarios: %d\n", len(plan.Scenarios))
	fmt.Printf("  Stages:    %d\n", len(plan.LoadProfile.Stages))

	totalSteps := 0
	for _, s := range plan.Scenarios {
		totalSteps += len(s.Steps)
	}
	fmt.Printf("  Steps:     %d\n", totalSteps)
	return nil
}

func reportCommand(args []string) error {
	var inputPath string
	var outputPath string
	var format string = "summary"

	for i := 0; i < len(args); i++ {
		switch args[i] {
		case "--input", "-i":
			if i+1 >= len(args) {
				return fmt.Errorf("--input requires a file path argument")
			}
			i++
			inputPath = args[i]
		case "--output", "-o":
			if i+1 >= len(args) {
				return fmt.Errorf("--output requires a file path argument")
			}
			i++
			outputPath = args[i]
		case "--format", "-f":
			if i+1 >= len(args) {
				return fmt.Errorf("--format requires: summary|json|junit")
			}
			i++
			format = args[i]
		default:
			return fmt.Errorf("unknown argument: %s", args[i])
		}
	}

	if inputPath == "" {
		return fmt.Errorf("--input is required\nUsage: loopramp report --input <results.json>")
	}

	data, err := os.ReadFile(inputPath)
	if err != nil {
		return fmt.Errorf("failed to read input file: %w", err)
	}

	var results orchestrator.ResultsOutput
	if err := json.Unmarshal(data, &results); err != nil {
		return fmt.Errorf("failed to parse results JSON: %w", err)
	}

	switch format {
	case "summary":
		printSummary(&results)
	case "json":
		// Pretty-print the JSON
		pretty, _ := json.MarshalIndent(results, "", "  ")
		if outputPath != "" {
			return os.WriteFile(outputPath, pretty, 0644)
		}
		fmt.Println(string(pretty))
	case "junit":
		junit := generateJUnit(&results)
		if outputPath != "" {
			return os.WriteFile(outputPath, []byte(junit), 0644)
		}
		fmt.Println(junit)
	default:
		return fmt.Errorf("unknown format: %s (supported: summary, json, junit)", format)
	}

	return nil
}

func printSummary(r *orchestrator.ResultsOutput) {
	fmt.Println("╔══════════════════════════════════════════════════════════════╗")
	fmt.Printf("║  Loop Ramp — Test Results: %-33s║\n", r.TestName)
	fmt.Println("╠══════════════════════════════════════════════════════════════╣")
	fmt.Printf("║  Status:          %-42s║\n", r.Status)
	fmt.Printf("║  Total Requests:  %-42d║\n", r.TotalRequests)
	fmt.Printf("║  RPS:             %-42.1f║\n", r.RPS)
	fmt.Printf("║  Error Rate:      %-42s║\n", fmt.Sprintf("%.2f%%", r.ErrorRate*100))
	fmt.Println("╠══════════════════════════════════════════════════════════════╣")
	fmt.Printf("║  P50 Latency:     %-42s║\n", fmt.Sprintf("%.1f ms", r.Latency.P50Ms))
	fmt.Printf("║  P95 Latency:     %-42s║\n", fmt.Sprintf("%.1f ms", r.Latency.P95Ms))
	fmt.Printf("║  P99 Latency:     %-42s║\n", fmt.Sprintf("%.1f ms", r.Latency.P99Ms))
	fmt.Println("╚══════════════════════════════════════════════════════════════╝")
}

func generateJUnit(r *orchestrator.ResultsOutput) string {
	failures := 0
	var testCases string

	// Use thresholds from the results if available, otherwise use defaults
	for _, t := range r.Thresholds {
		passed := evaluateThresholdForJUnit(t.Operator, t.Actual, t.Expected)
		if !passed {
			failures++
		}
		testCases += fmt.Sprintf(`    <testcase name="%s" classname="loopramp.thresholds" time="0">
`, escapeXML(t.Metric))
		if !passed {
			testCases += fmt.Sprintf(`      <failure message="%s threshold breached: actual %.2f, expected %s %.2f">%s: %.4f</failure>
`, escapeXML(t.Metric), t.Actual, t.Operator, t.Expected, escapeXML(t.Metric), t.Actual)
		}
		testCases += "    </testcase>\n"
	}

	// If no thresholds in results, fall back to basic checks
	if len(r.Thresholds) == 0 {
		// Error rate check
		errPassed := r.ErrorRate < 0.01
		if !errPassed {
			failures++
		}
		testCases += `    <testcase name="error_rate" classname="loopramp.thresholds" time="0">
`
		if !errPassed {
			testCases += fmt.Sprintf(`      <failure message="Error rate %.2f%% exceeds 1%% default threshold">Error rate: %.4f</failure>
`, r.ErrorRate*100, r.ErrorRate)
		}
		testCases += "    </testcase>\n"
	}

	totalTests := len(r.Thresholds)
	if totalTests == 0 {
		totalTests = 1
	}

	return fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="Loop Ramp: %s" tests="%d" failures="%d" errors="0" time="0">
%s</testsuite>
`, escapeXML(r.TestName), totalTests, failures, testCases)
}

func evaluateThresholdForJUnit(operator string, actual, expected float64) bool {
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

func escapeXML(s string) string {
	result := ""
	for _, c := range s {
		switch c {
		case '&':
			result += "&amp;"
		case '<':
			result += "&lt;"
		case '>':
			result += "&gt;"
		case '"':
			result += "&quot;"
		case '\'':
			result += "&apos;"
		default:
			result += string(c)
		}
	}
	return result
}

func printUsage() {
	fmt.Fprintf(os.Stderr, `Loop Ramp Engine v%s
Enterprise Performance Testing — Execution Engine

USAGE:
    loopramp <command> [options]

COMMANDS:
    run         Execute a performance test
    validate    Validate a test plan without running
    report      Generate reports from results
    version     Print engine version
    help        Show this help message

RUN OPTIONS:
    --config, -c <path>       Path to test plan JSON file (required)
    --metrics-port <port>     SSE metrics server port (default: 7700)
    --output, -o <path>       Output results file path
    --quiet, -q               Suppress log output (for CI/CD)
    --no-metrics              Disable SSE metrics server (for CI/CD)

VALIDATE OPTIONS:
    --config, -c <path>       Path to test plan JSON file (required)

REPORT OPTIONS:
    --input, -i <path>        Path to results JSON file (required)
    --output, -o <path>       Output file path (stdout if omitted)
    --format, -f <format>     Output format: summary|json|junit (default: summary)

EXIT CODES:
    0    Test passed — all thresholds met
    1    Test failed — threshold breach or runtime error
    2    Usage error — invalid arguments or missing config

EXAMPLES:
    # Run a test and output results
    loopramp run --config test.json --output results.json

    # CI/CD mode: quiet, no metrics server, exit code indicates pass/fail
    loopramp run --config test.json -q --no-metrics --output results.json

    # Validate a test plan
    loopramp validate --config test.json

    # Generate JUnit XML for CI integration
    loopramp report --input results.json --format junit --output report.xml

    # Pipeline gate example (bash)
    loopramp run -c test.json -q --no-metrics -o results.json && echo "PASS" || echo "FAIL"

`, Version)
}

func initLogger() *zap.Logger {
	cfg := zap.Config{
		Level:       zap.NewAtomicLevelAt(zap.InfoLevel),
		Development: false,
		Encoding:    "json",
		EncoderConfig: zapcore.EncoderConfig{
			TimeKey:        "ts",
			LevelKey:       "level",
			NameKey:        "logger",
			CallerKey:      "caller",
			MessageKey:     "msg",
			StacktraceKey:  "stacktrace",
			LineEnding:     zapcore.DefaultLineEnding,
			EncodeLevel:    zapcore.LowercaseLevelEncoder,
			EncodeTime:     zapcore.ISO8601TimeEncoder,
			EncodeDuration: zapcore.MillisDurationEncoder,
			EncodeCaller:   zapcore.ShortCallerEncoder,
		},
		OutputPaths:      []string{"stderr"},
		ErrorOutputPaths: []string{"stderr"},
	}

	logger, err := cfg.Build()
	if err != nil {
		return zap.NewNop()
	}
	return logger
}
