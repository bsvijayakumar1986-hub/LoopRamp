.PHONY: build test bench clean lint

# Build variables
BINARY_NAME=loopramp
BUILD_DIR=bin
GO_FLAGS=-trimpath -ldflags="-s -w"

# Build the engine binary
build:
	go build $(GO_FLAGS) -o $(BUILD_DIR)/$(BINARY_NAME) ./cmd/loopramp

# Build for Windows
build-windows:
	GOOS=windows GOARCH=amd64 go build $(GO_FLAGS) -o $(BUILD_DIR)/$(BINARY_NAME).exe ./cmd/loopramp

# Build for macOS (Apple Silicon)
build-darwin-arm64:
	GOOS=darwin GOARCH=arm64 go build $(GO_FLAGS) -o $(BUILD_DIR)/$(BINARY_NAME)-darwin-arm64 ./cmd/loopramp

# Build for macOS (Intel)
build-darwin-amd64:
	GOOS=darwin GOARCH=amd64 go build $(GO_FLAGS) -o $(BUILD_DIR)/$(BINARY_NAME)-darwin-amd64 ./cmd/loopramp

# Build for Linux
build-linux:
	GOOS=linux GOARCH=amd64 go build $(GO_FLAGS) -o $(BUILD_DIR)/$(BINARY_NAME)-linux-amd64 ./cmd/loopramp

# Build all platforms
build-all: build-windows build-darwin-arm64 build-darwin-amd64 build-linux

# Run all tests with race detector
test:
	go test ./... -v -race -count=1

# Run tests with coverage
test-coverage:
	go test ./... -race -coverprofile=coverage.out -covermode=atomic
	go tool cover -func=coverage.out

# Run benchmarks
bench:
	go test ./... -bench=. -benchmem -run=^$

# Lint (requires golangci-lint)
lint:
	golangci-lint run ./...

# Clean build artifacts
clean:
	rm -rf $(BUILD_DIR)
	rm -f coverage.out

# Run the engine with example config
run-example:
	go run ./cmd/loopramp run --config ../examples/basic-http-test.json
