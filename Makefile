.PHONY: help build test test-watch demo clean ci-smoke install

# Default values
INSTANCES ?= 10
DELAY ?= 30000
TARGET ?= http://mock-server:8080
MEMORY ?= 200m
CPUS ?= 0.25

help:
	@echo "Video Playback Testbed Makefile"
	@echo ""
	@echo "Available targets:"
	@echo "  help          - Show this help message"
	@echo "  install       - Install dependencies for all components"
	@echo "  build         - Build all Docker images"
	@echo "  test          - Run full test suite"
	@echo "  test-watch    - Run tests in watch mode"
	@echo "  demo          - Run demo with configurable parameters"
	@echo "  ci-smoke      - Run CI smoke tests"
	@echo "  clean         - Clean up containers and images"
	@echo ""
	@echo "Demo parameters (with defaults):"
	@echo "  INSTANCES=$(INSTANCES)    - Number of client instances"
	@echo "  DELAY=$(DELAY)        - Refresh delay in milliseconds"
	@echo "  TARGET=$(TARGET)      - Target URL"
	@echo "  MEMORY=$(MEMORY)          - Memory limit per container"
	@echo "  CPUS=$(CPUS)            - CPU limit per container"
	@echo ""
	@echo "Example:"
	@echo "  make demo INSTANCES=5 DELAY=10000"

install:
	@echo "Installing dependencies..."
	cd client && npm install
	cd controller && npm install
	cd mock-server && npm install
	cd tests && npm install

build:
	@echo "Building Docker images..."
	docker build -t video-playback-client ./client
	docker build -t mock-video-server ./mock-server

test:
	@echo "Running test suite..."
	cd tests && npm test

test-watch:
	@echo "Running tests in watch mode..."
	cd tests && npm run test:watch

demo: build
	@echo "Starting demo with $(INSTANCES) instances, $(DELAY)ms delay"
	@echo "Target: $(TARGET)"
	@echo "Resources: $(MEMORY) memory, $(CPUS) CPUs"

	@echo "Starting mock server..."
	sudo docker compose up -d mock-server

	@echo "Waiting for mock server to be ready..."
	@timeout 30 sh -c 'until sudo docker compose exec mock-server node -e "require('\''http'\'').get('\''http://127.0.0.1:8080/health'\'', res => process.exit(res.statusCode === 200 ? 0 : 1)).on('\''error'\'', () => process.exit(1))"; do sleep 1; done' || (echo "Mock server failed to start" && exit 1)

	@echo "Starting video playback clients..."
	cd controller && ./controller.js start --target $(TARGET) --instances $(INSTANCES) --delay $(DELAY) --mem $(MEMORY) --cpus $(CPUS)

	@echo ""
	@echo "Demo is running! Check status with:"
	@echo "  cd controller && ./controller.js status"
	@echo "  cd controller && ./controller.js logs -f"
	@echo ""
	@echo "Stop the demo with:"
	@echo "  make clean"

ci-smoke: build
	@echo "Running CI smoke tests..."
	@echo "Starting mock server..."
	sudo docker compose up -d mock-server

	@echo "Waiting for mock server..."
	@timeout 30 sh -c 'until sudo docker compose exec mock-server node -e "require('\''http'\'').get('\''http://127.0.0.1:8080/health'\'', res => process.exit(res.statusCode === 200 ? 0 : 1)).on('\''error'\'', () => process.exit(1))"; do sleep 1; done'

	@echo "Running smoke test with 2 clients for 60 seconds..."
	cd controller && timeout 60 ./controller.js start --target http://mock-server:8080 --instances 2 --delay 10000 --mem 100m --cpus 0.1 || true

	@echo "Checking if clients started..."
	cd controller && ./controller.js status

	@echo "Getting logs..."
	cd controller && timeout 10 ./controller.js logs || true

	@echo "Smoke test completed"
	make clean

clean:
	@echo "Cleaning up..."
	cd controller && ./controller.js stop || true
	sudo docker compose down -v --remove-orphans
	sudo docker system prune -f

.DEFAULT_GOAL := help