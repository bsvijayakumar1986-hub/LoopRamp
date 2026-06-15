# Loop Ramp — Architecture Document

## Overview

Loop Ramp is a three-layer desktop application for enterprise performance testing:

1. **Go Execution Engine** — High-concurrency HTTP load generation
2. **Tauri/Rust Bridge** — Process management, persistence, system APIs
3. **React Frontend** — Visual test builder, real-time dashboard, results analysis

## Design Principles

1. **Performance is a feature.** The tool itself must be fast. Idle RAM < 50MB. GC pauses < 2ms.
2. **Security by default.** TLS 1.2+ enforced. No data leaves the machine. UUID validation on all IDs.
3. **AI is optional.** Every feature works without Ollama. AI enhances, never gates.
4. **Git-friendly.** JSON test plans. No binary formats. Clean diffs.
5. **Offline-first.** No internet required. No accounts. No telemetry.

## Communication Architecture

```
React (WebView)
    │
    │ Tauri IPC (invoke)
    ▼
Rust Bridge
    │
    │ Child Process (stdio) + SSE (HTTP localhost:7700)
    ▼
Go Engine
    │
    │ HTTP/HTTPS
    ▼
Target System Under Test
```

### Why This Architecture?

- **Go for load generation:** Goroutines provide 10K+ concurrent connections in ~200MB RAM.
  OS threads would require 10-20GB for the same concurrency.
- **Rust for the bridge:** Tauri uses the OS webview (15MB idle vs 150MB Electron).
  Rust provides memory safety for process management without GC overhead.
- **React for UI:** Rich ecosystem, fast development, excellent real-time update patterns.
- **SSE over WebSocket:** Unidirectional metrics flow (engine → UI). SSE auto-reconnects,
  works through proxies, and is simpler than WebSocket for this use case.

## Go Engine Internals

### Worker Pool

The pool uses a bounded goroutine pattern with dynamic scaling:

- Workers check `targetVUsers` between iterations and self-terminate if over-provisioned
- New workers are launched when the scheduler signals scale-up
- Rate limiting via `golang.org/x/time/rate` token bucket
- `sync.Pool` for request context reuse (prevents GC pressure)

### Metrics Collection

- **Hot path (per-request):** Atomic counters only. Zero mutex contention.
- **Histogram:** Sharded across 16 instances to reduce lock contention by ~94%.
- **Snapshot (1/sec):** Merges all shards, computes percentiles, serializes to JSON.

### GC Tuning

At 10K RPS, naive allocation creates ~10K objects/second for GC to track.
Mitigations:
- `sync.Pool` for `RequestContext` objects
- Pre-allocated response buffers
- `GOGC=200` reduces GC frequency (trades memory for latency)
- `GOMEMLIMIT` provides a soft ceiling

## Security Model

### Tauri CSP

The Content Security Policy restricts the webview to:
- Scripts: self only (no inline, no eval)
- Connections: self + localhost:7700 (engine) + localhost:11434 (Ollama)
- No external resources loaded

### Path Traversal Prevention

All file operations validate IDs as UUIDs before constructing paths.
No user-supplied strings are used directly in file paths.

### Process Isolation

The Go engine runs as a child process with:
- No network access except the target URL and localhost metrics port
- stdout/stderr captured by the Rust bridge
- Killed on app exit (no orphan processes)

## Data Flow

### Test Execution

1. User configures test in React UI
2. React serializes test plan as JSON
3. Tauri writes JSON to temp file
4. Tauri spawns Go engine with `--config <path>`
5. Go engine starts SSE server on localhost:7700
6. React subscribes to SSE stream
7. Go engine executes load profile, streams metrics
8. On completion, Go engine writes summary to stdout
9. Tauri reads summary, persists to storage
10. React displays results

### AI Analysis

1. User clicks "Analyse Results"
2. React builds prompt from metrics summary
3. React POSTs to Ollama localhost:11434
4. Ollama streams response tokens
5. React renders markdown in real-time
6. No data leaves the machine at any point
