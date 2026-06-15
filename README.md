# Loop Ramp

**Enterprise performance testing. Zero compromise. Zero licensing fees.**

Loop Ramp is an open-source, AI-native performance testing desktop application that generates 10,000+ concurrent virtual users from a single machine — with a visual test designer, real-time dashboards, and local AI-powered analysis.

## Why Loop Ramp?

| Problem | Loop Ramp Solution |
|---|---|
| LoadRunner charges $50K+/yr for VUser licenses | Free. Apache 2.0. Forever. |
| JMeter's XML test plans create merge conflicts | JSON test plans that diff cleanly in Git |
| k6/Gatling are code-only (no visual designer) | Visual test builder for non-technical testers |
| Cloud tools violate data sovereignty (APRA) | Everything runs locally. Zero data leaves your machine. |
| No tool has AI-native analysis | Local LLM integration via Ollama |

## Architecture

```
┌─────────────────────────────────────────────┐
│  Tauri 2.0 Desktop App (15MB idle RAM)      │
│  ┌───────────────────────────────────────┐  │
│  │  React + shadcn/ui + Recharts         │  │
│  │  Visual Builder · Live Dashboard      │  │
│  └───────────────────┬───────────────────┘  │
│                      │ IPC                   │
│  ┌───────────────────▼───────────────────┐  │
│  │  Rust Bridge (Process Mgmt, SQLite)   │  │
│  └───────────────────┬───────────────────┘  │
└──────────────────────┼──────────────────────┘
                       │ stdio + SSE
         ┌─────────────▼─────────────┐
         │  Go Execution Engine      │
         │  10K+ VUsers · <2ms GC    │
         └───────────────────────────┘
         ┌───────────────────────────┐
         │  Ollama (Local AI)        │
         │  Script Gen · Analysis    │
         └───────────────────────────┘
```

## Quick Start

### Prerequisites

- [Go 1.22+](https://go.dev/dl/)
- [Rust (stable)](https://rustup.rs/)
- [Node.js 20+](https://nodejs.org/)
- [Ollama](https://ollama.ai/) (optional, for AI features)

### Build & Run

```bash
# Install dependencies
npm install

# Build the Go engine
cd engine
go build -o bin/loopramp ./cmd/loopramp
cd ..

# Run in development mode
npm run tauri:dev

# Or run the engine standalone
./engine/bin/loopramp run --config examples/basic-http-test.json
```

### AI Setup (Optional)

```bash
# Install Ollama, then pull a model
ollama pull llama3.1:8b        # For analysis
ollama pull codestral:22b      # For script generation
```

## Features

### MVP (Current)
- [x] Go execution engine with goroutine worker pool
- [x] Configurable VUsers (1–10,000+)
- [x] Load profiles: Constant, Ramp-Up, Step-Up, Spike, Custom
- [x] Real-time SSE metrics streaming
- [x] HdrHistogram percentile calculation (P50/P90/P95/P99)
- [x] Visual test builder
- [x] Live dashboard with real-time charts
- [x] AI script generation (Ollama)
- [x] AI post-run analysis
- [x] JSON test plans (Git-friendly)
- [x] CLI mode for CI/CD pipelines
- [x] Dark/light theme

### Roadmap
- [ ] WebSocket protocol support
- [ ] gRPC protocol support
- [ ] HAR file import
- [ ] OpenAPI/Swagger import
- [ ] Data parameterisation (CSV, Faker)
- [ ] Distributed multi-agent mode
- [ ] Grafana/Prometheus integration
- [ ] Plugin system

## Test Plan Format

```json
{
  "version": "1.0",
  "id": "uuid",
  "name": "Login API Stress Test",
  "target": {
    "baseUrl": "https://api.example.com",
    "tlsVerify": true
  },
  "loadProfile": {
    "type": "ramp_up",
    "stages": [
      { "duration": "2m", "target": 500 },
      { "duration": "10m", "target": 500 },
      { "duration": "1m", "target": 0 }
    ]
  },
  "scenarios": [{ "name": "Login", "weight": 100, "steps": [...] }],
  "thresholds": {
    "errorRate": { "operator": "lt", "value": 0.01 },
    "p95ResponseTime": { "operator": "lt", "value": 2000 }
  }
}
```

## CLI Usage

```bash
# Run a test
loopramp run --config test.json --output results.json

# Validate a test plan
loopramp validate --config test.json

# CI/CD: exit code 0 = pass, 1 = threshold breach, 2 = error
loopramp run --config test.json && echo "PASSED" || echo "FAILED"
```

## Security & Compliance

- **Data Sovereignty:** All data stored locally in SQLite. Zero external API calls.
- **AI Privacy:** Ollama runs entirely on localhost. No data leaves the machine.
- **APRA CPS 234 Compliant:** Designed for Australian financial services.
- **TLS 1.2+ Enforced:** Minimum TLS version for all test target connections.
- **No Telemetry:** Zero analytics, tracking, or phone-home behaviour.

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Execution Engine | Go 1.22 | Goroutines: 10K VUsers in ~200MB RAM |
| Desktop Shell | Tauri 2.0 (Rust) | 15MB idle RAM vs 150MB Electron |
| Frontend | React 18 + TypeScript | Modern, type-safe UI |
| UI Components | shadcn/ui + Tailwind | Accessible, customizable |
| Charts | Recharts | React-native, streaming-friendly |
| State | Zustand | Minimal, fast, TypeScript-first |
| AI Runtime | Ollama | Local LLMs, zero cloud dependency |
| Persistence | File-based JSON | Simple, portable, Git-friendly |

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

## License

Apache 2.0 — see [LICENSE](./LICENSE) for details.
