const { execSync } = require('child_process');

beforeAll(() => {
  console.log('Setting up test environment...');
});

afterAll(() => {
  console.log('Cleaning up test environment...');
  try {
    execSync('docker compose -f ../docker-compose.yml down -v 2>/dev/null', { stdio: 'ignore' });
    execSync('cd ../controller && ./controller.js stop 2>/dev/null', { stdio: 'ignore' });
  } catch (error) {
  }
});

global.testTimeout = 30000;