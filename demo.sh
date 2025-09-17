#!/bin/bash

set -e

INSTANCES=${INSTANCES:-10}
DELAY=${DELAY:-30000}
TARGET=${TARGET:-http://mock-server:8080}
MEMORY=${MEMORY:-200m}
CPUS=${CPUS:-0.25}

echo "==============================================================================="
echo "Video Playback Testbed Demo"
echo "==============================================================================="
echo ""
echo "Configuration:"
echo "  Target URL: $TARGET"
echo "  Instances: $INSTANCES"
echo "  Refresh Delay: ${DELAY}ms"
echo "  Memory Limit: $MEMORY per container"
echo "  CPU Limit: $CPUS per container"
echo ""

echo "Building Docker images..."
docker build -q -t video-playback-client ./client
docker build -q -t mock-video-server ./mock-server

echo "Starting mock server..."
docker compose up -d mock-server

echo "Waiting for mock server to be ready..."
timeout 60 sh -c 'until curl -f http://localhost:8080/health 2>/dev/null; do
  echo -n "."
  sleep 2
done' || {
  echo "❌ Mock server failed to start"
  exit 1
}

echo ""
echo "✅ Mock server is ready at http://localhost:8080"
echo ""

echo "Starting $INSTANCES video playback clients..."
cd controller
./controller.js start --target "$TARGET" --instances "$INSTANCES" --delay "$DELAY" --mem "$MEMORY" --cpus "$CPUS"

echo ""
echo "==============================================================================="
echo "Demo is now running!"
echo "==============================================================================="
echo ""
echo "Available commands:"
echo "  Check status:    cd controller && ./controller.js status"
echo "  View logs:       cd controller && ./controller.js logs -f"
echo "  Scale clients:   cd controller && ./controller.js scale --instances <number>"
echo "  Stop demo:       cd controller && ./controller.js stop"
echo "  Cleanup:         make clean"
echo ""
echo "Web interfaces:"
echo "  Mock server:     http://localhost:8080"
echo "  Server health:   http://localhost:8080/health"
echo "  Server metrics:  http://localhost:8080/metrics"
echo ""

echo "Press Ctrl+C to stop monitoring, or wait for automatic status check..."

trap 'echo ""; echo "Demo monitoring stopped. Clients are still running."; exit 0' INT

sleep 10

echo "Current status:"
./controller.js status

echo ""
echo "Sample logs (last 20 lines):"
timeout 5 ./controller.js logs | tail -20 || echo "(logs not available yet)"

echo ""
echo "==============================================================================="
echo "Demo setup complete!"
echo "==============================================================================="
echo ""
echo "To stop the demo:"
echo "  cd controller && ./controller.js stop"
echo "  docker compose down"
echo ""
echo "Or use: make clean"