// Package httpclient provides a high-performance, configurable HTTP client
// optimized for load testing scenarios with connection pooling and keep-alive.
package httpclient

import (
	"crypto/tls"
	"net"
	"net/http"
	"time"
)

// Config holds HTTP client configuration.
type Config struct {
	// TimeoutMs is the total request timeout in milliseconds.
	TimeoutMs int
	// TLSSkipVerify disables TLS certificate verification (use only for testing).
	TLSSkipVerify bool
	// FollowRedirects enables automatic redirect following.
	FollowRedirects bool
	// MaxRedirects is the maximum number of redirects to follow.
	MaxRedirects int
	// MaxIdleConns is the maximum number of idle connections across all hosts.
	MaxIdleConns int
	// MaxIdleConnsPerHost is the maximum idle connections per host.
	MaxIdleConnsPerHost int
	// KeepAliveTimeout is the duration to keep idle connections alive.
	KeepAliveTimeout time.Duration
}

// DefaultConfig returns a production-ready HTTP client configuration
// optimized for high-concurrency load testing.
func DefaultConfig() *Config {
	return &Config{
		TimeoutMs:           30_000,
		TLSSkipVerify:       false, // Security: always verify TLS by default
		FollowRedirects:     true,
		MaxRedirects:        10,
		MaxIdleConns:        10_000,
		MaxIdleConnsPerHost: 10_000,
		KeepAliveTimeout:    90 * time.Second,
	}
}

// NewClient creates a new HTTP client with the given configuration.
// The client is optimized for high-concurrency load generation with:
// - Large connection pool (10K idle connections)
// - HTTP/2 support
// - Configurable TLS verification
// - Connection keep-alive
func NewClient(cfg *Config) *http.Client {
	if cfg == nil {
		cfg = DefaultConfig()
	}

	transport := &http.Transport{
		// Connection pool — sized for 10K+ concurrent VUsers
		MaxIdleConns:        cfg.MaxIdleConns,
		MaxIdleConnsPerHost: cfg.MaxIdleConnsPerHost,
		MaxConnsPerHost:     0, // Unlimited active connections per host
		IdleConnTimeout:     cfg.KeepAliveTimeout,

		// TLS configuration
		TLSHandshakeTimeout: 10 * time.Second,
		TLSClientConfig: &tls.Config{
			InsecureSkipVerify: cfg.TLSSkipVerify,
			MinVersion:         tls.VersionTLS12, // Security: enforce TLS 1.2+
		},

		// HTTP/2 support
		ForceAttemptHTTP2: true,

		// Timeouts
		ResponseHeaderTimeout: time.Duration(cfg.TimeoutMs) * time.Millisecond,
		ExpectContinueTimeout: 1 * time.Second,

		// Dialer configuration
		DialContext: (&net.Dialer{
			Timeout:   30 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,

		// Buffer sizes
		WriteBufferSize: 4096,
		ReadBufferSize:  4096,
	}

	client := &http.Client{
		Transport: transport,
		Timeout:   time.Duration(cfg.TimeoutMs) * time.Millisecond,
	}

	// Configure redirect policy
	if !cfg.FollowRedirects {
		client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		}
	} else {
		maxRedirects := cfg.MaxRedirects
		client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
			if len(via) >= maxRedirects {
				return http.ErrUseLastResponse
			}
			return nil
		}
	}

	return client
}

// CloseIdleConnections closes all idle connections in the client's transport.
// Call this when shutting down the engine to release resources.
func CloseIdleConnections(client *http.Client) {
	if transport, ok := client.Transport.(*http.Transport); ok {
		transport.CloseIdleConnections()
	}
}
