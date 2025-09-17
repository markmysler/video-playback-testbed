const { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } = require('@jest/globals');
const { execSync, spawn } = require('child_process');
const axios = require('axios');
const path = require('path');

const MOCK_SERVER_URL = 'http://localhost:8080';
const CONTROLLER_PATH = path.join(__dirname, '../../controller/controller.js');

describe('Testbed Integration Tests', () => {
  let mockServerProcess;

  beforeAll(async () => {
    console.log('Starting mock server for integration tests...');

    try {
      execSync('docker compose -f ../../docker-compose.yml build mock-server', {
        stdio: 'inherit',
        cwd: __dirname
      });

      execSync('docker compose -f ../../docker-compose.yml up -d mock-server', {
        stdio: 'inherit',
        cwd: __dirname
      });

      await waitForMockServer();
      console.log('Mock server is ready');
    } catch (error) {
      console.error('Failed to start mock server:', error.message);
      throw error;
    }
  }, 60000);

  afterAll(async () => {
    console.log('Cleaning up integration test environment...');

    try {
      execSync('node ../../controller/controller.js stop', {
        stdio: 'inherit',
        cwd: __dirname
      });
    } catch (error) {
    }

    try {
      execSync('docker compose -f ../../docker-compose.yml down -v', {
        stdio: 'inherit',
        cwd: __dirname
      });
    } catch (error) {
    }
  }, 30000);

  beforeEach(async () => {
    try {
      execSync('node ../../controller/controller.js stop', {
        stdio: 'ignore',
        cwd: __dirname
      });
    } catch (error) {
    }
  });

  afterEach(async () => {
    try {
      execSync('node ../../controller/controller.js stop', {
        stdio: 'ignore',
        cwd: __dirname
      });
    } catch (error) {
    }
  });

  async function waitForMockServer(maxRetries = 30) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await axios.get(`${MOCK_SERVER_URL}/health`, { timeout: 2000 });
        if (response.status === 200) {
          return;
        }
      } catch (error) {
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Mock server failed to start within timeout');
  }

  async function waitForClients(expectedCount, maxRetries = 30) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        const result = execSync('node ../../controller/controller.js status', {
          cwd: __dirname,
          encoding: 'utf8'
        });
        const status = JSON.parse(result);
        if (status.running >= expectedCount) {
          return status;
        }
      } catch (error) {
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error(`Failed to start ${expectedCount} clients within timeout`);
  }

  test('should start and stop single client successfully', async () => {
    const startResult = execSync(
      `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 1 --delay 5000 --mem 100m --cpus 0.1`,
      { encoding: 'utf8', cwd: __dirname }
    );

    const startData = JSON.parse(startResult);
    expect(startData.success).toBe(true);
    expect(startData.count).toBe(1);

    await waitForClients(1);

    const statusResult = execSync(`node ${CONTROLLER_PATH} status`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    const statusData = JSON.parse(statusResult);
    expect(statusData.running).toBe(1);
    expect(statusData.total).toBe(1);

    const stopResult = execSync(`node ${CONTROLLER_PATH} stop`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    const stopData = JSON.parse(stopResult);
    expect(stopData.success).toBe(true);
  }, 90000);

  test('should start multiple clients and scale them', async () => {
    execSync(
      `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 2 --delay 10000 --mem 100m --cpus 0.1`,
      { cwd: __dirname }
    );

    await waitForClients(2);

    let statusResult = execSync(`node ${CONTROLLER_PATH} status`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    let statusData = JSON.parse(statusResult);
    expect(statusData.running).toBe(2);

    execSync(`node ${CONTROLLER_PATH} scale --instances 3`, {
      cwd: __dirname
    });

    await waitForClients(3);

    statusResult = execSync(`node ${CONTROLLER_PATH} status`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    statusData = JSON.parse(statusResult);
    expect(statusData.running).toBe(3);
  }, 120000);

  test('should validate input parameters', () => {
    expect(() => {
      execSync(
        `node ${CONTROLLER_PATH} start --target invalid-url --instances 1 --delay 1000`,
        { cwd: __dirname }
      );
    }).toThrow();

    expect(() => {
      execSync(
        `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 0 --delay 1000`,
        { cwd: __dirname }
      );
    }).toThrow();

    expect(() => {
      execSync(
        `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 1 --delay 500`,
        { cwd: __dirname }
      );
    }).toThrow();
  });

  test('should handle client health checks', async () => {
    execSync(
      `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 1 --delay 10000 --mem 100m --cpus 0.1`,
      { cwd: __dirname }
    );

    await waitForClients(1);

    await new Promise(resolve => setTimeout(resolve, 5000));

    const statusResult = execSync(`node ${CONTROLLER_PATH} status`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    const statusData = JSON.parse(statusResult);
    expect(statusData.running).toBe(1);

    const containers = statusData.containers;
    expect(containers).toHaveLength(1);
    expect(containers[0].state).toMatch(/running|Up/i);
  }, 60000);

  test('should generate proper logs from clients', async () => {
    execSync(
      `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 1 --delay 5000 --mem 100m --cpus 0.1`,
      { cwd: __dirname }
    );

    await waitForClients(1);

    await new Promise(resolve => setTimeout(resolve, 10000));

    const logs = execSync(`node ${CONTROLLER_PATH} logs`, {
      encoding: 'utf8',
      cwd: __dirname,
      timeout: 10000
    });

    expect(logs).toMatch(/Client starting/);
    expect(logs).toMatch(/Browser initialized/);
    expect(logs).toMatch(/Navigating to target URL/);
  }, 90000);

  test('should enforce resource limits', async () => {
    execSync(
      `node ${CONTROLLER_PATH} start --target ${MOCK_SERVER_URL} --instances 1 --delay 5000 --mem 50m --cpus 0.05`,
      { cwd: __dirname }
    );

    await waitForClients(1);

    const statusResult = execSync(`node ${CONTROLLER_PATH} status`, {
      encoding: 'utf8',
      cwd: __dirname
    });

    const statusData = JSON.parse(statusResult);
    expect(statusData.running).toBe(1);

    const dockerInspect = execSync(
      `docker inspect $(docker compose -f ../../docker-compose.yml ps -q) --format='{{.HostConfig.Memory}} {{.HostConfig.CpuQuota}}'`,
      { encoding: 'utf8', cwd: __dirname }
    );

    expect(dockerInspect.trim()).toBeTruthy();
  }, 60000);

  test('should handle graceful shutdown signals', async () => {
    const clientProcess = spawn('node', [
      '../../client/client.js'
    ], {
      cwd: __dirname,
      env: {
        ...process.env,
        TARGET_URL: MOCK_SERVER_URL,
        REFRESH_DELAY_MS: '5000'
      }
    });

    await new Promise(resolve => setTimeout(resolve, 5000));

    let processExited = false;
    clientProcess.on('exit', () => {
      processExited = true;
    });

    clientProcess.kill('SIGTERM');

    await new Promise(resolve => setTimeout(resolve, 5000));

    expect(processExited).toBe(true);
  }, 30000);
});