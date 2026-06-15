# Contributing to Loop Ramp

Thank you for your interest in contributing to Loop Ramp. This document provides guidelines and information for contributors.

## Code of Conduct

Be respectful, constructive, and professional. We're building enterprise software — act like it.

## Getting Started

### Prerequisites

- Go 1.22+
- Rust (stable channel)
- Node.js 20+
- npm 10+

### Development Setup

```bash
# Clone the repository
git clone https://github.com/loop-ramp/loop-ramp.git
cd loop-ramp

# Install Node dependencies
npm install

# Build the Go engine
cd engine
go build -o bin/loopramp ./cmd/loopramp
cd ..

# Run in development mode
npm run tauri:dev
```

### Running Tests

```bash
# Go engine tests
cd engine && go test ./... -v -race

# Frontend tests
npm run test

# With coverage
cd engine && go test ./... -coverprofile=coverage.out
npm run test:coverage
```

## Project Structure

```
loop-ramp/
├── engine/          # Go execution engine
│   ├── cmd/         # CLI entry points
│   ├── internal/    # Private packages
│   └── pkg/         # Public packages
├── src/             # React frontend
│   ├── components/  # UI components
│   ├── hooks/       # React hooks
│   ├── stores/      # Zustand state
│   └── types/       # TypeScript types
├── src-tauri/       # Tauri Rust backend
│   └── src/         # Rust source
└── docs/            # Documentation
```

## Contribution Guidelines

### Pull Requests

1. Fork the repository and create a feature branch from `main`
2. Write clear, descriptive commit messages
3. Include tests for new functionality
4. Ensure all tests pass before submitting
5. Update documentation if behaviour changes
6. Keep PRs focused — one feature or fix per PR

### Commit Messages

Use conventional commits:

```
feat: add WebSocket protocol support
fix: resolve connection pool exhaustion at 5K VUsers
docs: update CI/CD integration guide
test: add benchmark for histogram merge
refactor: extract metrics aggregation into separate package
```

### Code Style

**Go:**
- Follow standard Go conventions (`gofmt`, `go vet`)
- Use `zap` for structured logging
- Use `context.Context` for cancellation propagation
- Prefer atomic operations over mutexes on hot paths
- Document exported types and functions

**TypeScript/React:**
- Strict TypeScript (no `any` unless absolutely necessary)
- Functional components with hooks
- Zod schemas for runtime validation
- Tailwind CSS for styling (no inline styles)

**Rust:**
- Follow `clippy` recommendations
- Use `thiserror` for error types
- Document public functions

### Security

- Never commit secrets, API keys, or credentials
- Validate all user input (file paths, URLs, port numbers)
- Use parameterized queries if adding database operations
- Prefer `crypto.randomUUID()` over `Math.random()` for IDs
- All network communication must be localhost-only by default

## Areas for Contribution

### Good First Issues

- Add new assertion types (regex match, XML path)
- Improve error messages in the config parser
- Add keyboard shortcuts to the UI
- Write documentation for specific features

### Intermediate

- WebSocket protocol handler
- HAR file import parser
- Data parameterisation (CSV reader)
- Additional chart types for the dashboard

### Advanced

- gRPC protocol support
- Distributed execution mode
- Custom scripting runtime (embedded Deno)
- Correlation engine for dynamic tokens

## License

By contributing, you agree that your contributions will be licensed under the Apache License 2.0.
