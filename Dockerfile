# Loop Ramp Engine — Docker Image
# Multi-stage build for minimal image size (~15MB)
#
# Usage:
#   docker build -t loopramp .
#   docker run --rm -v $(pwd)/tests:/tests loopramp run -c /tests/plan.json -q --no-metrics

FROM golang:1.22-alpine AS builder

WORKDIR /build

# Cache dependencies
COPY engine/go.mod engine/go.sum ./
RUN go mod download

# Build the binary
COPY engine/ .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build -trimpath -ldflags="-s -w" -o /loopramp ./cmd/loopramp

# Runtime image
FROM alpine:3.19

# Security: run as non-root
RUN adduser -D -u 1000 loopramp && \
    apk add --no-cache ca-certificates

USER loopramp
WORKDIR /home/loopramp

COPY --from=builder /loopramp /usr/local/bin/loopramp

# Health check
HEALTHCHECK --interval=30s --timeout=3s \
    CMD loopramp version || exit 1

ENTRYPOINT ["loopramp"]
CMD ["help"]
