// Package config defines the test plan schema and provides parsing/validation.
package config

import "time"

// TestPlan is the top-level test plan configuration.
type TestPlan struct {
	Version     string      `json:"version"`
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Description string      `json:"description,omitempty"`
	Target      Target      `json:"target"`
	LoadProfile LoadProfile `json:"loadProfile"`
	Scenarios   []Scenario  `json:"scenarios"`
	DataFiles   []DataFile  `json:"dataFiles,omitempty"`
	Thresholds  *Thresholds `json:"thresholds,omitempty"`
	Metadata    *Metadata   `json:"metadata,omitempty"`
}

// Target defines the system under test.
type Target struct {
	BaseURL        string            `json:"baseUrl"`
	DefaultHeaders map[string]string `json:"defaultHeaders,omitempty"`
	TLSVerify      bool              `json:"tlsVerify"`
	Timeout        int               `json:"timeout,omitempty"` // milliseconds
}

// LoadProfile defines how VUser count changes over time.
type LoadProfile struct {
	Type   string  `json:"type"`
	Stages []Stage `json:"stages"`
}

// Stage is a single phase in the load profile.
type Stage struct {
	Duration string `json:"duration"`
	Target   int    `json:"target"`
}

// Scenario is a named group of test steps with a weight.
type Scenario struct {
	Name      string     `json:"name"`
	Weight    int        `json:"weight"`
	ThinkTime *ThinkTime `json:"thinkTime,omitempty"`
	Steps     []Step     `json:"steps"`
}

// ThinkTime defines the pause between requests within a scenario.
type ThinkTime struct {
	Type   string  `json:"type"` // "fixed", "random", "gaussian"
	Value  int     `json:"value,omitempty"`
	Min    int     `json:"min,omitempty"`
	Max    int     `json:"max,omitempty"`
	Mean   float64 `json:"mean,omitempty"`
	Stddev float64 `json:"stddev,omitempty"`
}

// Step is a single HTTP request in a scenario.
type Step struct {
	Name       string            `json:"name"`
	Method     string            `json:"method"`
	Path       string            `json:"path"`
	Headers    map[string]string `json:"headers,omitempty"`
	Body       *RequestBody      `json:"body,omitempty"`
	Assertions []Assertion       `json:"assertions,omitempty"`
	Extract    []Extraction      `json:"extract,omitempty"`
}

// RequestBody defines the request body content.
type RequestBody struct {
	Type     string `json:"type"` // "none", "raw", "template", "file"
	Content  string `json:"content,omitempty"`
	Template string `json:"template,omitempty"`
	Path     string `json:"path,omitempty"`
}

// Assertion defines a validation check on the response.
type Assertion struct {
	Type     string `json:"type"` // "status", "responseTime", "jsonPath", "bodyContains", "headerExists"
	Value    any    `json:"value,omitempty"`
	Operator string `json:"operator,omitempty"`
	Path     string `json:"path,omitempty"`
}

// Extraction defines a value to extract from the response for use in subsequent requests.
type Extraction struct {
	Name string `json:"name"`
	Type string `json:"type"` // "jsonPath", "regex", "header"
	Path string `json:"path"`
}

// DataFile references an external data file for parameterisation.
type DataFile struct {
	Name  string `json:"name"`
	Path  string `json:"path"`
	Order string `json:"order"` // "sequential", "random"
}

// Thresholds define pass/fail criteria for the test run.
type Thresholds struct {
	ErrorRate        *Threshold `json:"errorRate,omitempty"`
	P95ResponseTime  *Threshold `json:"p95ResponseTime,omitempty"`
	P99ResponseTime  *Threshold `json:"p99ResponseTime,omitempty"`
	MinRPS           *Threshold `json:"minRps,omitempty"`
}

// Threshold is a single pass/fail criterion.
type Threshold struct {
	Operator string  `json:"operator"` // "lt", "lte", "gt", "gte"
	Value    float64 `json:"value"`
}

// Metadata holds non-functional information about the test plan.
type Metadata struct {
	CreatedAt     int64    `json:"createdAt"`
	UpdatedAt     int64    `json:"updatedAt"`
	Tags          []string `json:"tags,omitempty"`
	AIGenerated   bool     `json:"aiGenerated,omitempty"`
	AIConfidence  float64  `json:"aiConfidence,omitempty"`
	AIAssumptions []string `json:"aiAssumptions,omitempty"`
}

// ParsedStage is a Stage with the duration parsed into a time.Duration.
type ParsedStage struct {
	Duration time.Duration
	Target   int
}
