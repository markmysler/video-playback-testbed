# Video Playback Testbed

A horizontally scalable testbed for automated video playback testing using containerized headless browsers.

## Overview

This testbed allows you to spin up multiple lightweight Docker containers that automatically navigate to a target URL, locate video elements, and continuously play them with configurable refresh intervals. It's designed for testing video streaming performance, load testing video servers, and validating video playback across multiple simulated clients.

## Features

- **Horizontal Scaling**: Launch 1-100 concurrent client containers
- **Resource Controls**: Strict per-container CPU and memory limits
- **Headless Automation**: Playwright-based browser automation in headless mode
- **Health Monitoring**: Built-in health checks and status monitoring
- **Security**: External URL protection with explicit allowlist controls
- **CLI & HTTP API**: Both command-line and HTTP interfaces
- **Comprehensive Testing**: Full unit, integration, and security test suites

## Quick Start

### Prerequisites

- Docker (20.0+)
- Docker Compose
- Node.js (18.0+)
- Make (optional, for convenience commands)

### Installation

1. Clone or extract the project:
```bash
cd video-playback-testbed
```

2. Install dependencies:
```bash
make install
# OR manually:
# cd client && npm install
# cd ../controller && npm install
# cd ../mock-server && npm install
# cd ../tests && npm install
```

3. Build Docker images:
```bash
make build
```

### Running a Demo

Run a quick demo with default settings:
```bash
make demo
# Uses: 10 instances, 30 second delay, targeting mock server
```

Or with custom parameters:
```bash
make demo INSTANCES=5 DELAY=10000 TARGET=http://localhost:8080
```

Or use the demo script directly:
```bash
./demo.sh
```

## Usage

### Command Line Interface

The controller provides a comprehensive CLI for managing the testbed:

#### Start Clients
```bash
cd controller
./controller.js start --target http://localhost:8080 --instances 20 --delay 30000 --mem 200m --cpus 0.25
```

**Parameters:**
- `--target <url>`: Target URL for video playback (required)
- `--instances <number>`: Number of client containers (1-100)
- `--delay <ms>`: Refresh delay in milliseconds (≥1000)
- `--mem <memory>`: Memory limit per container (e.g., 200m, 1g)
- `--cpus <cpus>`: CPU limit per container (0.1-8.0)

#### Monitor and Control
```bash
# Check status
./controller.js status

# View logs
./controller.js logs
./controller.js logs -f  # Follow logs

# Scale up/down
./controller.js scale --instances 50

# Stop all clients
./controller.js stop
```

### HTTP API

Start the HTTP API server:
```bash
cd controller
./controller.js server --port 8080
```

#### API Endpoints

**Start clients:**
```bash
curl -X POST http://localhost:8080/start \
  -H "Content-Type: application/json" \
  -d '{
    "target": "http://mock-server:8080",
    "instances": 10,
    "delay": 30000,
    "memory": "200m",
    "cpus": "0.25"
  }'
```

**Get status:**
```bash
curl http://localhost:8080/status
```

**Scale clients:**
```bash
curl -X POST http://localhost:8080/scale \
  -H "Content-Type: application/json" \
  -d '{"instances": 20}'
```

**Stop clients:**
```bash
curl -X POST http://localhost:8080/stop
```

## Testing

### Running Tests

Run the complete test suite:
```bash
make test
```

Run specific test categories:
```bash
cd tests
npm run test:unit        # Unit tests only
npm run test:integration # Integration tests only
npm run test:security    # Security tests only
```

### Watch Mode for Development

Run tests in watch mode during development:
```bash
make test-watch
# OR
cd tests && npm run test:watch
```

### CI Smoke Test

Run the same smoke test that CI uses:
```bash
make ci-smoke
```

### Test Change Protection

This project includes test change protection to maintain test integrity. Any changes to test files require explicit confirmation:

```bash
cd tests
./confirm_test_change.sh "Description of test changes"
```

The confirmation script prevents unauthorized test modifications and maintains an audit log.

## Architecture

### Components

```
video-playback-testbed/
├── client/                 # Playwright-based video client
│   ├── client.js          # Main client application
│   ├── Dockerfile         # Client container definition
│   └── package.json       # Client dependencies
├── controller/             # Orchestration controller
│   ├── controller.js      # CLI and HTTP API controller
│   ├── docker-compose.yml # Generated compose files
│   └── package.json       # Controller dependencies
├── mock-server/            # Test video server
│   ├── server.js          # Mock video streaming server
│   ├── Dockerfile         # Server container definition
│   └── package.json       # Server dependencies
├── tests/                  # Comprehensive test suite
│   ├── unit/              # Unit tests
│   ├── integration/       # Integration tests
│   ├── security/          # Security tests
│   └── confirm_test_change.sh # Test change protection
├── .github/workflows/      # CI/CD configuration
└── Makefile               # Convenience commands
```

### Client Architecture

Each client container runs:
- **Playwright Browser**: Headless Chromium instance
- **Video Automation**: Automatic video detection and playback
- **Health Server**: HTTP health check endpoint on port 3000
- **Retry Logic**: Exponential backoff on failures
- **Signal Handling**: Graceful shutdown on SIGTERM/SIGINT

### Browser Configuration

Clients launch Chromium with optimized flags:
```javascript
[
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling'
]
```

## Resource Management

### Default Resource Limits

- **Memory**: 200MB per container
- **CPU**: 0.25 cores per container
- **Maximum Instances**: 100 containers
- **Minimum Refresh Delay**: 1000ms

### Resource Calculation

For capacity planning:

| Instances | Memory Usage | CPU Usage | Recommended Host |
|-----------|--------------|-----------|------------------|
| 10        | ~2GB         | ~2.5 cores| 4GB RAM, 4 cores |
| 25        | ~5GB         | ~6 cores  | 8GB RAM, 8 cores |
| 50        | ~10GB        | ~12 cores | 16GB RAM, 16 cores|
| 100       | ~20GB        | ~25 cores | 32GB RAM, 32 cores|

### Monitoring Resource Usage

```bash
# Check container resource usage
docker stats

# Check system resources
docker system df
docker system events
```

## Security Features

### External URL Protection

By default, only local and development URLs are allowed:
- `localhost`, `127.0.0.1`
- `.local` domains
- `mock-server` (Docker internal)

To allow external URLs:
```bash
export ALLOW_EXTERNAL_TARGETS=true
./controller.js start --target https://example.com --instances 1 --delay 5000
```

### Input Validation

- URL protocol restrictions (HTTP/HTTPS only)
- Instance count limits (1-100)
- Resource limit validation
- Command injection prevention
- Malformed input rejection

### Container Security

- Non-root user execution
- Resource limits enforcement
- Network isolation
- Read-only filesystem where possible

## Logging and Monitoring

### Structured Logging

All components output structured JSON logs:

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "info",
  "message": "Video playing successfully",
  "clientId": "client-1",
  "currentTime": 5.2,
  "duration": 30.0
}
```

### Key Log Events

**Client Events:**
- `Client starting` - Container initialization
- `Browser initialized` - Playwright ready
- `Navigating to target URL` - Page navigation
- `Video playing successfully` - Playback confirmed
- `Refreshing page` - Reload cycle
- `Shutting down gracefully` - Clean shutdown

**Controller Events:**
- `Containers started successfully` - Launch complete
- `Containers scaled successfully` - Scale operation
- `Containers stopped successfully` - Shutdown complete

### Health Monitoring

Each client exposes health status:
```bash
# Check individual client health
curl http://localhost:3000/health

# Response
{
  "status": "healthy",
  "targetUrl": "http://mock-server:8080",
  "refreshDelay": 30000,
  "uptime": 120.5
}
```

## Troubleshooting

### Common Issues

**Mock server not accessible:**
```bash
# Check if mock server is running
docker-compose ps mock-server

# Check logs
docker-compose logs mock-server

# Restart mock server
docker-compose restart mock-server
```

**Clients failing to start video:**
```bash
# Check client logs
./controller.js logs

# Look for navigation or video errors
./controller.js logs | grep -E "(error|failed|timeout)"

# Check resource constraints
docker stats
```

**Resource exhaustion:**
```bash
# Reduce instance count
./controller.js scale --instances 5

# Reduce resource limits
./controller.js stop
./controller.js start --target URL --instances 10 --delay 5000 --mem 100m --cpus 0.1
```

### Debug Mode

Enable verbose logging:
```bash
# Client debug mode
docker-compose exec client-1 sh
# Inside container
DEBUG=* node client.js

# Check browser console
# (Add --headed flag in client.js for visual debugging)
```

### Performance Tuning

**For higher loads:**
```bash
# Reduce refresh delay
--delay 5000

# Reduce memory per container
--mem 100m

# Reduce CPU per container
--cpus 0.1

# Use more efficient browser flags
# (Modify client.js browser launch options)
```

## Development

### Code Structure

**Client (`client/client.js`):**
- `VideoPlaybackClient` class
- Browser lifecycle management
- Video detection and playback
- Health monitoring
- Error handling with retries

**Controller (`controller/controller.js`):**
- `TestbedController` class
- Docker Compose generation
- CLI command handling
- HTTP API server
- Input validation

### Contributing

1. Run tests before changes:
```bash
make test
```

2. Use test-driven development:
```bash
make test-watch
```

3. Confirm any test changes:
```bash
cd tests
./confirm_test_change.sh "Description of changes"
```

4. Ensure CI passes:
```bash
make ci-smoke
```

### Adding New Features

1. Add unit tests first
2. Implement feature
3. Add integration tests
4. Update documentation
5. Test security implications

## CI/CD

### GitHub Actions Workflow

The project includes comprehensive CI/CD:

- **Test Suite**: Unit, integration, and security tests
- **Lint & Format**: Code quality checks
- **Smoke Test**: End-to-end validation
- **Security Scan**: Dependency and secret scanning
- **Build & Push**: Docker image artifacts
- **Test Protection**: Prevents unauthorized test changes

### Local CI Testing

```bash
# Run the same tests as CI
make test
make ci-smoke

# Check code quality
find . -name "*.js" -not -path "./node_modules/*" | xargs node -c
```

## License

This project is provided as-is for educational and testing purposes.

## Sample Log Output

```
{"timestamp":"2024-01-15T10:30:00.000Z","level":"info","message":"Client starting","clientId":"client-1","targetUrl":"http://mock-server:8080","refreshDelay":30000}
{"timestamp":"2024-01-15T10:30:01.200Z","level":"info","message":"Browser initialized successfully","clientId":"client-1"}
{"timestamp":"2024-01-15T10:30:02.100Z","level":"info","message":"Navigating to target URL","clientId":"client-1","url":"http://mock-server:8080"}
{"timestamp":"2024-01-15T10:30:03.500Z","level":"info","message":"Video element found","clientId":"client-1","count":1,"duration":30,"currentTime":0,"paused":false}
{"timestamp":"2024-01-15T10:30:04.000Z","level":"info","message":"Video playing successfully","clientId":"client-1","playing":true,"currentTime":0.5,"duration":30}
{"timestamp":"2024-01-15T10:30:34.000Z","level":"info","message":"Refreshing page","clientId":"client-1"}
```

---

For questions or issues, please refer to the test suite and error logs for detailed debugging information.