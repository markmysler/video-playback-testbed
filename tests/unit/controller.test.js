const { describe, test, expect, beforeEach, afterEach } = require('@jest/globals');
const TestbedController = require('../../controller/controller');

describe('TestbedController Unit Tests', () => {
  let controller;

  beforeEach(() => {
    controller = new TestbedController();
  });

  afterEach(() => {
    if (controller && controller.cleanup) {
      controller.cleanup();
    }
  });

  describe('Input Validation', () => {
    describe('validateTarget', () => {
      test('should accept localhost URLs', () => {
        expect(() => controller.validateTarget('http://localhost:8080')).not.toThrow();
        expect(() => controller.validateTarget('https://127.0.0.1:3000')).not.toThrow();
        expect(() => controller.validateTarget('http://mock-server:8080')).not.toThrow();
        expect(() => controller.validateTarget('https://app.local:8080')).not.toThrow();
      });

      test('should reject external URLs by default', () => {
        expect(() => controller.validateTarget('http://example.com')).toThrow('External targets are not allowed');
        expect(() => controller.validateTarget('https://google.com')).toThrow('External targets are not allowed');
        expect(() => controller.validateTarget('http://192.168.1.100')).toThrow('External targets are not allowed');
      });

      test('should accept external URLs when explicitly allowed', () => {
        process.env.ALLOW_EXTERNAL_TARGETS = 'true';
        const externalController = new TestbedController();

        expect(() => externalController.validateTarget('http://example.com')).not.toThrow();
        expect(() => externalController.validateTarget('https://google.com')).not.toThrow();

        delete process.env.ALLOW_EXTERNAL_TARGETS;
      });

      test('should reject invalid protocols', () => {
        expect(() => controller.validateTarget('ftp://localhost:8080')).toThrow('Only HTTP and HTTPS protocols are allowed');
        expect(() => controller.validateTarget('file:///path/to/file')).toThrow('Only HTTP and HTTPS protocols are allowed');
        expect(() => controller.validateTarget('javascript:alert(1)')).toThrow('Invalid target URL');
      });

      test('should reject malformed URLs', () => {
        expect(() => controller.validateTarget('not-a-url')).toThrow('Invalid target URL');
        expect(() => controller.validateTarget('http://')).toThrow('Invalid target URL');
        expect(() => controller.validateTarget('')).toThrow('Invalid target URL');
      });
    });

    describe('validateInstances', () => {
      test('should accept valid instance counts', () => {
        expect(controller.validateInstances('1')).toBe(1);
        expect(controller.validateInstances('10')).toBe(10);
        expect(controller.validateInstances('50')).toBe(50);
        expect(controller.validateInstances('100')).toBe(100);
      });

      test('should reject invalid instance counts', () => {
        expect(() => controller.validateInstances('0')).toThrow('Instances must be a positive integer between 1 and 100');
        expect(() => controller.validateInstances('-1')).toThrow('Instances must be a positive integer between 1 and 100');
        expect(() => controller.validateInstances('101')).toThrow('Instances must be a positive integer between 1 and 100');
        expect(() => controller.validateInstances('abc')).toThrow('Instances must be a positive integer between 1 and 100');
        expect(() => controller.validateInstances('1.5')).toThrow('Instances must be a positive integer between 1 and 100');
      });
    });

    describe('validateDelay', () => {
      test('should accept valid delays', () => {
        expect(controller.validateDelay('1000')).toBe(1000);
        expect(controller.validateDelay('5000')).toBe(5000);
        expect(controller.validateDelay('60000')).toBe(60000);
      });

      test('should reject invalid delays', () => {
        expect(() => controller.validateDelay('999')).toThrow('Delay must be at least 1000 milliseconds');
        expect(() => controller.validateDelay('0')).toThrow('Delay must be at least 1000 milliseconds');
        expect(() => controller.validateDelay('-1000')).toThrow('Delay must be at least 1000 milliseconds');
        expect(() => controller.validateDelay('abc')).toThrow('Delay must be at least 1000 milliseconds');
      });
    });

    describe('validateMemory', () => {
      test('should accept valid memory formats', () => {
        expect(controller.validateMemory('200m')).toBe('200m');
        expect(controller.validateMemory('1g')).toBe('1g');
        expect(controller.validateMemory('512k')).toBe('512k');
        expect(controller.validateMemory('100')).toBe('100');
      });

      test('should reject invalid memory formats', () => {
        expect(() => controller.validateMemory('200x')).toThrow('Memory must be in format like 200m, 1g, 512k');
        expect(() => controller.validateMemory('abc')).toThrow('Memory must be in format like 200m, 1g, 512k');
        expect(() => controller.validateMemory('')).toThrow('Memory must be in format like 200m, 1g, 512k');
      });
    });

    describe('validateCpus', () => {
      test('should accept valid CPU values', () => {
        expect(controller.validateCpus('0.1')).toBe(0.1);
        expect(controller.validateCpus('0.25')).toBe(0.25);
        expect(controller.validateCpus('1')).toBe(1);
        expect(controller.validateCpus('2.5')).toBe(2.5);
        expect(controller.validateCpus('8')).toBe(8);
      });

      test('should reject invalid CPU values', () => {
        expect(() => controller.validateCpus('0')).toThrow('CPUs must be a positive number between 0.1 and 8');
        expect(() => controller.validateCpus('-1')).toThrow('CPUs must be a positive number between 0.1 and 8');
        expect(() => controller.validateCpus('9')).toThrow('CPUs must be a positive number between 0.1 and 8');
        expect(() => controller.validateCpus('abc')).toThrow('CPUs must be a positive number between 0.1 and 8');
      });
    });
  });

  describe('Docker Compose Configuration', () => {
    test('should generate valid compose configuration', () => {
      const config = controller.generateComposeConfig(
        'http://localhost:8080',
        3,
        5000,
        '200m',
        0.25
      );

      expect(config.version).toBe('3.8');
      expect(config.networks.testbed.driver).toBe('bridge');
      expect(Object.keys(config.services)).toHaveLength(3);

      const service = config.services['client-1'];
      expect(service.build).toBe('../client');
      expect(service.environment.TARGET_URL).toBe('http://localhost:8080');
      expect(service.environment.REFRESH_DELAY_MS).toBe('5000');
      expect(service.deploy.resources.limits.memory).toBe('200m');
      expect(service.deploy.resources.limits.cpus).toBe('0.25');
    });

    test('should create unique service names for each instance', () => {
      const config = controller.generateComposeConfig(
        'http://localhost:8080',
        5,
        1000,
        '100m',
        0.1
      );

      const serviceNames = Object.keys(config.services);
      expect(serviceNames).toEqual(['client-1', 'client-2', 'client-3', 'client-4', 'client-5']);
    });

    test('should include health checks for all services', () => {
      const config = controller.generateComposeConfig(
        'http://localhost:8080',
        2,
        1000,
        '100m',
        0.1
      );

      Object.values(config.services).forEach(service => {
        expect(service.healthcheck).toBeDefined();
        expect(service.healthcheck.test).toEqual([
          'CMD', 'wget', '--quiet', '--tries=1', '--spider', 'http://localhost:3000/health'
        ]);
      });
    });
  });

  describe('Security Features', () => {
    test('should block external targets by default', () => {
      expect(() => {
        controller.validateTarget('http://malicious-site.com');
      }).toThrow('External targets are not allowed');
    });

    test('should validate instance limits to prevent resource exhaustion', () => {
      expect(() => {
        controller.validateInstances('1000');
      }).toThrow('Instances must be a positive integer between 1 and 100');
    });

    test('should validate CPU limits to prevent resource exhaustion', () => {
      expect(() => {
        controller.validateCpus('100');
      }).toThrow('CPUs must be a positive number between 0.1 and 8');
    });

    test('should enforce minimum delay to prevent rapid requests', () => {
      expect(() => {
        controller.validateDelay('100');
      }).toThrow('Delay must be at least 1000 milliseconds');
    });
  });
});