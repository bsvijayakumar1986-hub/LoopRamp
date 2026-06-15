// Mock authentication API server for testing Loop Ramp.
// Run: go run testdata/mockserver.go
// Endpoint: POST http://localhost:8888/ — accepts JSON login, returns token
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Status    string `json:"status"`
	Token     string `json:"token"`
	ExpiresIn int    `json:"expires_in"`
}

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			json.NewEncoder(w).Encode(map[string]string{"error": "method not allowed"})
			return
		}

		var req LoginRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(map[string]string{"error": "invalid json"})
			return
		}

		// Simulate some processing time (5-15ms)
		time.Sleep(time.Duration(5+len(req.Username)) * time.Millisecond)

		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(LoginResponse{
			Status:    "success",
			Token:     "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyIjoiIiwiZXhwIjoxNzAwMDAwMDAwfQ.mock_signature",
			ExpiresIn: 3600,
		})
	})

	fmt.Println("Mock Auth API running on http://localhost:8888")
	fmt.Println("POST / with {\"username\":\"...\", \"password\":\"...\"}")
	http.ListenAndServe("127.0.0.1:8888", nil)
}
