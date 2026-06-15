// Package server implements the SSE (Server-Sent Events) metrics streaming server.
// It exposes real-time metrics from the execution engine to the Tauri frontend.
package server

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/loop-ramp/loop-ramp/engine/internal/metrics"
	"go.uber.org/zap"
)

// SSEServer provides real-time metrics streaming via Server-Sent Events.
// It runs on a configurable localhost port and serves the Tauri frontend.
type SSEServer struct {
	port      int
	collector *metrics.Collector
	logger    *zap.Logger
	server    *http.Server

	// Client management
	clientsMu sync.RWMutex
	clients   map[chan []byte]struct{}
}

// NewSSEServer creates a new SSE metrics server.
func NewSSEServer(port int, collector *metrics.Collector, logger *zap.Logger) *SSEServer {
	return &SSEServer{
		port:      port,
		collector: collector,
		logger:    logger,
		clients:   make(map[chan []byte]struct{}),
	}
}

// Start begins serving the SSE endpoint. It blocks until the context is cancelled.
func (s *SSEServer) Start(ctx context.Context) error {
	mux := http.NewServeMux()
	mux.HandleFunc("/metrics/stream", s.handleMetricsStream)
	mux.HandleFunc("/metrics/current", s.handleMetricsCurrent)
	mux.HandleFunc("/health", s.handleHealth)

	s.server = &http.Server{
		Addr:              fmt.Sprintf("127.0.0.1:%d", s.port),
		Handler:           s.corsMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
		WriteTimeout:      0, // SSE requires no write timeout
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 16, // 64KB max headers
	}

	// Start metrics broadcast ticker
	go s.broadcastLoop(ctx)

	// Start server in goroutine
	errChan := make(chan error, 1)
	go func() {
		s.logger.Info("SSE server starting", zap.Int("port", s.port))
		if err := s.server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			errChan <- err
		}
	}()

	// Wait for context cancellation or server error
	select {
	case <-ctx.Done():
		s.logger.Info("shutting down SSE server")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return s.server.Shutdown(shutdownCtx)
	case err := <-errChan:
		return fmt.Errorf("SSE server error: %w", err)
	}
}

func (s *SSEServer) handleMetricsStream(w http.ResponseWriter, r *http.Request) {
	// Validate request method
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set SSE headers
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no") // Disable nginx buffering

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "Streaming not supported", http.StatusInternalServerError)
		return
	}

	// Register client
	clientChan := make(chan []byte, 16)
	s.addClient(clientChan)
	defer s.removeClient(clientChan)

	// Send initial snapshot immediately
	snapshot := s.collector.Snapshot()
	data, _ := json.Marshal(snapshot)
	fmt.Fprintf(w, "data: %s\n\n", data)
	flusher.Flush()

	// Stream events until client disconnects
	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case msg, ok := <-clientChan:
			if !ok {
				return
			}
			fmt.Fprintf(w, "data: %s\n\n", msg)
			flusher.Flush()
		}
	}
}

func (s *SSEServer) handleMetricsCurrent(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	snapshot := s.collector.Snapshot()
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(snapshot)
}

func (s *SSEServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "healthy",
		"version": "0.1.0",
	})
}

func (s *SSEServer) broadcastLoop(ctx context.Context) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			snapshot := s.collector.Snapshot()
			data, err := json.Marshal(snapshot)
			if err != nil {
				s.logger.Error("failed to marshal metrics snapshot", zap.Error(err))
				continue
			}
			s.broadcast(data)
		}
	}
}

func (s *SSEServer) broadcast(data []byte) {
	s.clientsMu.RLock()
	defer s.clientsMu.RUnlock()

	for clientChan := range s.clients {
		select {
		case clientChan <- data:
		default:
			// Client is slow — drop the message rather than blocking
		}
	}
}

func (s *SSEServer) addClient(ch chan []byte) {
	s.clientsMu.Lock()
	s.clients[ch] = struct{}{}
	s.clientsMu.Unlock()
	s.logger.Debug("SSE client connected", zap.Int("totalClients", len(s.clients)))
}

func (s *SSEServer) removeClient(ch chan []byte) {
	s.clientsMu.Lock()
	delete(s.clients, ch)
	close(ch)
	s.clientsMu.Unlock()
	s.logger.Debug("SSE client disconnected", zap.Int("totalClients", len(s.clients)))
}

// corsMiddleware adds CORS headers for the Tauri webview.
// Only allows localhost origins for security.
func (s *SSEServer) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")

		// Only allow localhost origins (Tauri webview)
		if isLocalhostOrigin(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Max-Age", "86400")
		}

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		// Security headers
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")

		next.ServeHTTP(w, r)
	})
}

// isLocalhostOrigin checks if the origin is a localhost address.
// This restricts CORS to only the local Tauri webview.
// SECURITY: Only exact localhost patterns are allowed — no wildcards.
func isLocalhostOrigin(origin string) bool {
	if origin == "" {
		return false
	}
	switch {
	case len(origin) > 17 && origin[:17] == "http://localhost:":
		return true
	case len(origin) > 21 && origin[:21] == "http://127.0.0.1:":
		return true
	case origin == "tauri://localhost":
		return true
	case len(origin) > 18 && origin[:18] == "https://localhost:":
		return true
	default:
		return false
	}
}
