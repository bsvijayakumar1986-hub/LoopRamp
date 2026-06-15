package config

import (
	"testing"
)

func TestParse_ValidPlan(t *testing.T) {
	validJSON := `{
		"version": "1.0",
		"id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
		"name": "Test Plan",
		"target": {
			"baseUrl": "https://api.example.com",
			"tlsVerify": true,
			"timeout": 30000
		},
		"loadProfile": {
			"type": "ramp_up",
			"stages": [
				{"duration": "1m", "target": 100},
				{"duration": "5m", "target": 100},
				{"duration": "30s", "target": 0}
			]
		},
		"scenarios": [{
			"name": "Default",
			"weight": 100,
			"steps": [{
				"name": "GET /",
				"method": "GET",
				"path": "/"
			}]
		}]
	}`

	plan, err := Parse([]byte(validJSON))
	if err != nil {
		t.Fatalf("expected valid plan, got error: %v", err)
	}

	if plan.Name != "Test Plan" {
		t.Errorf("expected name 'Test Plan', got %q", plan.Name)
	}

	if plan.Target.BaseURL != "https://api.example.com" {
		t.Errorf("expected baseUrl 'https://api.example.com', got %q", plan.Target.BaseURL)
	}

	if len(plan.LoadProfile.Stages) != 3 {
		t.Errorf("expected 3 stages, got %d", len(plan.LoadProfile.Stages))
	}

	if len(plan.Scenarios) != 1 {
		t.Errorf("expected 1 scenario, got %d", len(plan.Scenarios))
	}
}

func TestParse_InvalidJSON(t *testing.T) {
	_, err := Parse([]byte(`{invalid json`))
	if err == nil {
		t.Fatal("expected error for invalid JSON")
	}
}

func TestValidate_MissingVersion(t *testing.T) {
	plan := &TestPlan{
		Version: "2.0",
		ID:      "test-id",
		Name:    "Test",
		Target:  Target{BaseURL: "https://example.com", TLSVerify: true},
		LoadProfile: LoadProfile{
			Type:   "constant",
			Stages: []Stage{{Duration: "1m", Target: 10}},
		},
		Scenarios: []Scenario{{
			Name:   "S1",
			Weight: 100,
			Steps:  []Step{{Name: "Step", Method: "GET", Path: "/"}},
		}},
	}

	err := Validate(plan)
	if err == nil {
		t.Fatal("expected error for unsupported version")
	}
}

func TestValidate_MissingName(t *testing.T) {
	plan := &TestPlan{
		Version: "1.0",
		ID:      "test-id",
		Name:    "",
		Target:  Target{BaseURL: "https://example.com", TLSVerify: true},
		LoadProfile: LoadProfile{
			Type:   "constant",
			Stages: []Stage{{Duration: "1m", Target: 10}},
		},
		Scenarios: []Scenario{{
			Name:   "S1",
			Weight: 100,
			Steps:  []Step{{Name: "Step", Method: "GET", Path: "/"}},
		}},
	}

	err := Validate(plan)
	if err == nil {
		t.Fatal("expected error for missing name")
	}
}

func TestValidate_InvalidBaseURL(t *testing.T) {
	tests := []struct {
		name    string
		baseURL string
	}{
		{"empty", ""},
		{"no scheme", "example.com"},
		{"ftp scheme", "ftp://example.com"},
		{"no host", "https://"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			plan := &TestPlan{
				Version: "1.0",
				ID:      "test-id",
				Name:    "Test",
				Target:  Target{BaseURL: tt.baseURL, TLSVerify: true},
				LoadProfile: LoadProfile{
					Type:   "constant",
					Stages: []Stage{{Duration: "1m", Target: 10}},
				},
				Scenarios: []Scenario{{
					Name:   "S1",
					Weight: 100,
					Steps:  []Step{{Name: "Step", Method: "GET", Path: "/"}},
				}},
			}

			err := Validate(plan)
			if err == nil {
				t.Fatalf("expected error for baseURL %q", tt.baseURL)
			}
		})
	}
}

func TestValidate_InvalidLoadProfile(t *testing.T) {
	tests := []struct {
		name    string
		profile LoadProfile
	}{
		{"invalid type", LoadProfile{Type: "invalid", Stages: []Stage{{Duration: "1m", Target: 10}}}},
		{"no stages", LoadProfile{Type: "constant", Stages: []Stage{}}},
		{"negative target", LoadProfile{Type: "constant", Stages: []Stage{{Duration: "1m", Target: -1}}}},
		{"target too high", LoadProfile{Type: "constant", Stages: []Stage{{Duration: "1m", Target: 200_000}}}},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			plan := &TestPlan{
				Version:     "1.0",
				ID:          "test-id",
				Name:        "Test",
				Target:      Target{BaseURL: "https://example.com", TLSVerify: true},
				LoadProfile: tt.profile,
				Scenarios: []Scenario{{
					Name:   "S1",
					Weight: 100,
					Steps:  []Step{{Name: "Step", Method: "GET", Path: "/"}},
				}},
			}

			err := Validate(plan)
			if err == nil {
				t.Fatalf("expected error for profile %+v", tt.profile)
			}
		})
	}
}

func TestValidate_InvalidScenario(t *testing.T) {
	tests := []struct {
		name     string
		scenario Scenario
	}{
		{"empty name", Scenario{Name: "", Weight: 100, Steps: []Step{{Name: "S", Method: "GET", Path: "/"}}}},
		{"weight too low", Scenario{Name: "S", Weight: 0, Steps: []Step{{Name: "S", Method: "GET", Path: "/"}}}},
		{"weight too high", Scenario{Name: "S", Weight: 101, Steps: []Step{{Name: "S", Method: "GET", Path: "/"}}}},
		{"no steps", Scenario{Name: "S", Weight: 100, Steps: []Step{}}},
		{"invalid method", Scenario{Name: "S", Weight: 100, Steps: []Step{{Name: "S", Method: "INVALID", Path: "/"}}}},
		{"empty path", Scenario{Name: "S", Weight: 100, Steps: []Step{{Name: "S", Method: "GET", Path: ""}}}},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			plan := &TestPlan{
				Version: "1.0",
				ID:      "test-id",
				Name:    "Test",
				Target:  Target{BaseURL: "https://example.com", TLSVerify: true},
				LoadProfile: LoadProfile{
					Type:   "constant",
					Stages: []Stage{{Duration: "1m", Target: 10}},
				},
				Scenarios: []Scenario{tt.scenario},
			}

			err := Validate(plan)
			if err == nil {
				t.Fatalf("expected error for scenario %+v", tt.scenario)
			}
		})
	}
}

func TestValidate_Thresholds(t *testing.T) {
	plan := &TestPlan{
		Version: "1.0",
		ID:      "test-id",
		Name:    "Test",
		Target:  Target{BaseURL: "https://example.com", TLSVerify: true},
		LoadProfile: LoadProfile{
			Type:   "constant",
			Stages: []Stage{{Duration: "1m", Target: 10}},
		},
		Scenarios: []Scenario{{
			Name:   "S1",
			Weight: 100,
			Steps:  []Step{{Name: "Step", Method: "GET", Path: "/"}},
		}},
		Thresholds: &Thresholds{
			ErrorRate: &Threshold{Operator: "invalid_op", Value: 0.01},
		},
	}

	err := Validate(plan)
	if err == nil {
		t.Fatal("expected error for invalid threshold operator")
	}
}
