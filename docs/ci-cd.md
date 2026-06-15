# CI/CD Integration Guide

Loop Ramp runs headless in any CI/CD pipeline. The engine binary uses exit codes to signal pass/fail, making it a natural quality gate.

## Exit Codes

| Code | Meaning |
|------|---------|
| 0 | Test passed — all thresholds met |
| 1 | Test failed — threshold breach or runtime error |
| 2 | Usage error — invalid arguments or missing config |

## Quick Start

```bash
# Run a test in CI mode (quiet, no SSE server)
loopramp run --config tests/load-test.json --quiet --no-metrics --output results.json

# Generate JUnit XML for test reporting
loopramp report --input results.json --format junit --output test-report.xml
```

## GitHub Actions

```yaml
name: Performance Test
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Go
        uses: actions/setup-go@v5
        with:
          go-version: '1.22'

      - name: Build Loop Ramp Engine
        working-directory: engine
        run: go build -o loopramp ./cmd/loopramp

      - name: Validate Test Plan
        working-directory: engine
        run: ./loopramp validate --config ../tests/api-load-test.json

      - name: Run Performance Test
        working-directory: engine
        run: |
          ./loopramp run \
            --config ../tests/api-load-test.json \
            --quiet \
            --no-metrics \
            --output results.json

      - name: Generate Report
        if: always()
        working-directory: engine
        run: ./loopramp report --input results.json --format junit --output report.xml

      - name: Upload Test Results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: performance-results
          path: |
            engine/results.json
            engine/report.xml

      - name: Publish JUnit Report
        if: always()
        uses: mikepenz/action-junit-report@v4
        with:
          report_paths: engine/report.xml
          check_name: Performance Thresholds
```

## Azure DevOps

```yaml
trigger:
  branches:
    include:
      - main

pool:
  vmImage: 'ubuntu-latest'

steps:
  - task: GoTool@0
    inputs:
      version: '1.22'

  - script: |
      cd engine
      go build -o loopramp ./cmd/loopramp
    displayName: 'Build Engine'

  - script: |
      cd engine
      ./loopramp run \
        --config ../tests/api-load-test.json \
        -q --no-metrics \
        -o results.json
    displayName: 'Run Performance Test'

  - script: |
      cd engine
      ./loopramp report -i results.json -f junit -o $(System.DefaultWorkingDirectory)/TEST-performance.xml
    displayName: 'Generate JUnit Report'
    condition: always()

  - task: PublishTestResults@2
    condition: always()
    inputs:
      testResultsFormat: 'JUnit'
      testResultsFiles: '**/TEST-performance.xml'
      testRunTitle: 'Performance Thresholds'
```

## Jenkins (Declarative Pipeline)

```groovy
pipeline {
    agent any

    stages {
        stage('Build Engine') {
            steps {
                dir('engine') {
                    sh 'go build -o loopramp ./cmd/loopramp'
                }
            }
        }

        stage('Performance Test') {
            steps {
                dir('engine') {
                    sh '''
                        ./loopramp run \
                            --config ../tests/api-load-test.json \
                            --quiet \
                            --no-metrics \
                            --output results.json
                    '''
                }
            }
        }

        stage('Report') {
            steps {
                dir('engine') {
                    sh './loopramp report -i results.json -f junit -o report.xml'
                }
            }
        }
    }

    post {
        always {
            junit 'engine/report.xml'
            archiveArtifacts artifacts: 'engine/results.json', fingerprint: true
        }
    }
}
```

## GitLab CI

```yaml
performance-test:
  stage: test
  image: golang:1.22
  script:
    - cd engine
    - go build -o loopramp ./cmd/loopramp
    - ./loopramp run -c ../tests/api-load-test.json -q --no-metrics -o results.json
    - ./loopramp report -i results.json -f junit -o report.xml
  artifacts:
    when: always
    paths:
      - engine/results.json
    reports:
      junit: engine/report.xml
```

## Docker

```dockerfile
FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY engine/ .
RUN go build -trimpath -ldflags="-s -w" -o /loopramp ./cmd/loopramp

FROM alpine:3.19
RUN apk add --no-cache ca-certificates
COPY --from=builder /loopramp /usr/local/bin/loopramp
ENTRYPOINT ["loopramp"]
```

Usage:
```bash
docker build -t loopramp .
docker run --rm -v $(pwd)/tests:/tests loopramp run -c /tests/load-test.json -q --no-metrics
```

## Test Plan for CI

A minimal test plan for pipeline gates:

```json
{
  "version": "1.0",
  "id": "ci-gate-test",
  "name": "API Performance Gate",
  "target": {
    "baseUrl": "https://api.staging.example.com",
    "tlsVerify": true,
    "timeout": 30000
  },
  "loadProfile": {
    "type": "ramp_up",
    "stages": [
      { "duration": "30s", "target": 50 },
      { "duration": "2m", "target": 50 },
      { "duration": "10s", "target": 0 }
    ]
  },
  "scenarios": [{
    "name": "Critical Path",
    "weight": 100,
    "steps": [{
      "name": "Health Check",
      "method": "GET",
      "path": "/health"
    }]
  }],
  "thresholds": {
    "errorRate": { "operator": "lt", "value": 0.01 },
    "p95ResponseTime": { "operator": "lt", "value": 500 }
  }
}
```

## Tips

- Use `--quiet` and `--no-metrics` in CI to reduce noise and avoid port conflicts
- Set thresholds in the test plan — the exit code reflects pass/fail automatically
- Use `--output` to save results for artifact archiving
- Use `loopramp report --format junit` for native CI test reporting integration
- Run `loopramp validate` as a pre-check step to catch config errors early
