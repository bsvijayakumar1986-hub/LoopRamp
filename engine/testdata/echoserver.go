// Simple echo server for local testing.
// Run: go run testdata/echoserver.go
package main

import (
	"fmt"
	"net/http"
	"time"
)

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		fmt.Fprintf(w, `{"status":"ok","method":"%s","path":"%s","time":"%s"}`,
			r.Method, r.URL.Path, time.Now().Format(time.RFC3339))
	})

	fmt.Println("Echo server running on http://localhost:8888")
	http.ListenAndServe("127.0.0.1:8888", nil)
}
