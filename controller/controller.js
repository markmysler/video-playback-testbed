#!/usr/bin/env node

const { Command } = require('commander');
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const express = require('express');
const yaml = require('js-yaml');

class TestbedController {
  constructor() {
    this.runningContainers = new Map();
    this.httpServer = null;
    this.allowExternalTargets = true;
  }

  log(level, message, data = {}) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      controller: 'testbed',
      ...data
    };
    console.log(JSON.stringify(logEntry));
  }

  validateTarget(targetUrl) {
    try {
      const url = new URL(targetUrl);

      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only HTTP and HTTPS protocols are allowed');
      }

      const isLocalhost = url.hostname === 'localhost' ||
                         url.hostname === '127.0.0.1' ||
                         url.hostname.endsWith('.local') ||
                         url.hostname === 'mock-server';

      if (!isLocalhost && !this.allowExternalTargets) {
        throw new Error('External targets are not allowed. Set ALLOW_EXTERNAL_TARGETS=true to enable.');
      }

      return true;
    } catch (error) {
      throw new Error(`Invalid target URL: ${error.message}`);
    }
  }

  validateInstances(instances) {
    const num = parseInt(instances);
    if (isNaN(num) || num <= 0 || num > 100) {
      throw new Error('Instances must be a positive integer between 1 and 100');
    }
    return num;
  }

  validateDelay(delay) {
    const num = parseInt(delay);
    if (isNaN(num) || num < 1000) {
      throw new Error('Delay must be at least 1000 milliseconds');
    }
    return num;
  }

  validateMemory(memory) {
    if (!memory.match(/^\d+[kmgt]?$/i)) {
      throw new Error('Memory must be in format like 200m, 1g, 512k');
    }
    return memory;
  }

  validateCpus(cpus) {
    const num = parseFloat(cpus);
    if (isNaN(num) || num <= 0 || num > 8) {
      throw new Error('CPUs must be a positive number between 0.1 and 8');
    }
    return num;
  }

  generateComposeConfig(targetUrl, instances, delay, memory, cpus) {
    const services = {};

    for (let i = 1; i <= instances; i++) {
      services[`client-${i}`] = {
        build: '../client',
        environment: {
          TARGET_URL: targetUrl,
          REFRESH_DELAY_MS: delay.toString()
        },
        deploy: {
          resources: {
            limits: {
              memory: memory,
              cpus: cpus.toString()
            }
          }
        },
        restart: 'unless-stopped',
        networks: ['testbed'],
        healthcheck: {
          test: ['CMD', 'wget', '--quiet', '--tries=1', '--spider', 'http://localhost:3000/health'],
          interval: '30s',
          timeout: '10s',
          retries: 3
        }
      };
    }

    return {
      version: '3.8',
      services,
      networks: {
        testbed: {
          driver: 'bridge'
        }
      }
    };
  }

  async writeComposeFile(config) {
    const yamlContent = yaml.dump(config);
    const composePath = path.join(__dirname, 'docker-compose.yml');
    fs.writeFileSync(composePath, yamlContent);
    return composePath;
  }

  async executeCommand(command, args = [], options = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: options.stdio || 'pipe',
        cwd: options.cwd || __dirname,
        ...options
      });

      let stdout = '';
      let stderr = '';

      if (child.stdout) {
        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });
      }

      if (child.stderr) {
        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });
      }

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ stdout, stderr, code });
        } else {
          reject(new Error(`Command failed with code ${code}: ${stderr}`));
        }
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  async buildImages() {
    this.log('info', 'Building client image');
    try {
      await this.executeCommand('docker', ['build', '-t', 'video-playback-client', '../client']);
      this.log('info', 'Client image built successfully');
    } catch (error) {
      this.log('error', 'Failed to build client image', { error: error.message });
      throw error;
    }
  }

  async startContainers(targetUrl, instances, delay, memory, cpus) {
    try {
      this.validateTarget(targetUrl);
      const validInstances = this.validateInstances(instances);
      const validDelay = this.validateDelay(delay);
      const validMemory = this.validateMemory(memory);
      const validCpus = this.validateCpus(cpus);

      this.log('info', 'Starting containers', {
        targetUrl,
        instances: validInstances,
        delay: validDelay,
        memory: validMemory,
        cpus: validCpus
      });

      await this.buildImages();

      const composeConfig = this.generateComposeConfig(
        targetUrl,
        validInstances,
        validDelay,
        validMemory,
        validCpus
      );

      const composePath = await this.writeComposeFile(composeConfig);
      this.log('info', 'Generated docker-compose.yml', { path: composePath });

      await this.executeCommand('docker', ['compose', 'up', '-d', '--remove-orphans']);

      const result = await this.executeCommand('docker', ['compose', 'ps', '-q']);
      const containerIds = result.stdout.trim().split('\n').filter(id => id);

      containerIds.forEach((id, index) => {
        this.runningContainers.set(`client-${index + 1}`, {
          id: id.trim(),
          targetUrl,
          memory: validMemory,
          cpus: validCpus
        });
      });

      this.log('info', 'Containers started successfully', {
        count: containerIds.length,
        containers: Array.from(this.runningContainers.keys())
      });

      return {
        success: true,
        containers: Array.from(this.runningContainers.keys()),
        count: containerIds.length
      };

    } catch (error) {
      this.log('error', 'Failed to start containers', { error: error.message });
      throw error;
    }
  }

  async stopContainers() {
    try {
      this.log('info', 'Stopping containers');

      await this.executeCommand('docker', ['compose', 'down']);

      const stoppedContainers = Array.from(this.runningContainers.keys());
      this.runningContainers.clear();

      this.log('info', 'Containers stopped successfully', {
        stopped: stoppedContainers
      });

      return {
        success: true,
        stopped: stoppedContainers
      };

    } catch (error) {
      this.log('error', 'Failed to stop containers', { error: error.message });
      throw error;
    }
  }

  async getStatus() {
    try {
      const result = await this.executeCommand('docker', ['compose', 'ps', '--format', 'json']);
      const containers = result.stdout.trim().split('\n')
        .filter(line => line)
        .map(line => JSON.parse(line));

      const status = {
        running: containers.filter(c => c.State === 'running').length,
        total: containers.length,
        containers: containers.map(c => ({
          name: c.Name,
          state: c.State,
          status: c.Status,
          ports: c.Ports
        }))
      };

      this.log('info', 'Container status retrieved', status);
      return status;

    } catch (error) {
      this.log('warn', 'Failed to get status', { error: error.message });
      return {
        running: 0,
        total: 0,
        containers: [],
        error: error.message
      };
    }
  }

  async getLogs(follow = false) {
    try {
      const args = ['logs'];
      if (follow) args.push('-f');

      await this.executeCommand('docker', ['compose', ...args], { stdio: 'inherit' });
    } catch (error) {
      this.log('error', 'Failed to get logs', { error: error.message });
      throw error;
    }
  }

  async scaleContainers(instances) {
    try {
      const validInstances = this.validateInstances(instances);

      this.log('info', 'Scaling containers', { instances: validInstances });

      await this.executeCommand('docker', ['compose', 'up', '-d', '--scale', `client=${validInstances}`]);

      const status = await this.getStatus();

      this.log('info', 'Containers scaled successfully', {
        newCount: status.running
      });

      return status;

    } catch (error) {
      this.log('error', 'Failed to scale containers', { error: error.message });
      throw error;
    }
  }

  startHttpServer(port = 8080) {
    const app = express();
    app.use(express.json());

    app.post('/start', async (req, res) => {
      try {
        const { target, instances, delay, memory = '200m', cpus = '0.25' } = req.body;

        if (!target || !instances || !delay) {
          return res.status(400).json({
            error: 'Missing required parameters: target, instances, delay'
          });
        }

        const result = await this.startContainers(target, instances, delay, memory, cpus);
        res.json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    });

    app.post('/stop', async (req, res) => {
      try {
        const result = await this.stopContainers();
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    app.get('/status', async (req, res) => {
      try {
        const status = await this.getStatus();
        res.json(status);
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    app.post('/scale', async (req, res) => {
      try {
        const { instances } = req.body;
        if (!instances) {
          return res.status(400).json({
            error: 'Missing required parameter: instances'
          });
        }

        const result = await this.scaleContainers(instances);
        res.json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    });

    this.httpServer = app.listen(port, () => {
      this.log('info', 'HTTP API server started', { port });
    });

    return this.httpServer;
  }

  async cleanup() {
    if (this.httpServer) {
      this.httpServer.close();
    }

    try {
      await this.stopContainers();
    } catch (error) {
      this.log('warn', 'Error during cleanup', { error: error.message });
    }
  }
}

async function main() {
  const program = new Command();
  const controller = new TestbedController();

  program
    .name('controller')
    .description('Video Playback Testbed Controller')
    .version('1.0.0');

  program
    .command('start')
    .description('Start video playback clients')
    .requiredOption('--target <url>', 'Target URL to playback')
    .requiredOption('--instances <number>', 'Number of client instances')
    .requiredOption('--delay <ms>', 'Refresh delay in milliseconds')
    .option('--mem <memory>', 'Memory limit per container', '200m')
    .option('--cpus <cpus>', 'CPU limit per container', '0.25')
    .action(async (options) => {
      try {
        const result = await controller.startContainers(
          options.target,
          options.instances,
          options.delay,
          options.mem,
          options.cpus
        );
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  program
    .command('stop')
    .description('Stop all running clients')
    .action(async () => {
      try {
        const result = await controller.stopContainers();
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  program
    .command('status')
    .description('Show status of running clients')
    .action(async () => {
      try {
        const status = await controller.getStatus();
        console.log(JSON.stringify(status, null, 2));
      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  program
    .command('logs')
    .description('Show logs from clients')
    .option('-f, --follow', 'Follow log output')
    .action(async (options) => {
      try {
        await controller.getLogs(options.follow);
      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  program
    .command('scale')
    .description('Scale the number of running clients')
    .requiredOption('--instances <number>', 'Number of client instances')
    .action(async (options) => {
      try {
        const result = await controller.scaleContainers(options.instances);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  program
    .command('server')
    .description('Start HTTP API server')
    .option('-p, --port <port>', 'Port to listen on', '8080')
    .action(async (options) => {
      try {
        controller.startHttpServer(parseInt(options.port));
        console.log(`HTTP API server started on port ${options.port}`);

        process.on('SIGTERM', async () => {
          console.log('Received SIGTERM, shutting down gracefully');
          await controller.cleanup();
          process.exit(0);
        });

        process.on('SIGINT', async () => {
          console.log('Received SIGINT, shutting down gracefully');
          await controller.cleanup();
          process.exit(0);
        });

      } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
      }
    });

  await program.parseAsync();
}

if (require.main === module) {
  main().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = TestbedController;