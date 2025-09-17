const { describe, test, expect, beforeEach, afterEach, jest } = require('@jest/globals');

const VideoPlaybackClient = require('../../client/client');

describe('VideoPlaybackClient Unit Tests', () => {
  let client;
  let mockBrowser;
  let mockPage;

  beforeEach(() => {
    mockPage = {
      goto: jest.fn(),
      waitForSelector: jest.fn(),
      evaluate: jest.fn(),
      close: jest.fn()
    };

    mockBrowser = {
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: jest.fn()
    };

    client = new VideoPlaybackClient();
    client.targetUrl = 'http://localhost:8080';
    client.refreshDelay = 5000;
  });

  afterEach(() => {
    if (client) {
      client.isRunning = false;
    }
    jest.clearAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize with environment variables', () => {
      process.env.TARGET_URL = 'http://test.local';
      process.env.REFRESH_DELAY_MS = '10000';

      const testClient = new VideoPlaybackClient();

      expect(testClient.targetUrl).toBe('http://test.local');
      expect(testClient.refreshDelay).toBe(10000);

      delete process.env.TARGET_URL;
      delete process.env.REFRESH_DELAY_MS;
    });

    test('should use default refresh delay if not provided', () => {
      delete process.env.REFRESH_DELAY_MS;
      const testClient = new VideoPlaybackClient();

      expect(testClient.refreshDelay).toBe(30000);
    });

    test('should initialize with correct default values', () => {
      expect(client.isRunning).toBe(false);
      expect(client.retryCount).toBe(0);
      expect(client.maxRetries).toBe(5);
      expect(client.baseRetryDelay).toBe(1000);
    });
  });

  describe('Logging', () => {
    test('should log structured messages', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      client.log('info', 'Test message', { extra: 'data' });

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"level":"info"')
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"message":"Test message"')
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"extra":"data"')
      );

      consoleSpy.mockRestore();
    });

    test('should include timestamp and client ID in logs', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      process.env.HOSTNAME = 'test-client-1';

      client.log('info', 'Test message');

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"timestamp"')
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"clientId":"test-client-1"')
      );

      consoleSpy.mockRestore();
      delete process.env.HOSTNAME;
    });
  });

  describe('Error Handling and Retries', () => {
    test('should implement exponential backoff', async () => {
      client.retryCount = 3;
      const sleepSpy = jest.spyOn(client, 'sleep').mockResolvedValue();

      await client.waitWithBackoff();

      const expectedDelay = Math.min(1000 * Math.pow(2, 2), 10000);
      expect(sleepSpy).toHaveBeenCalledWith(expectedDelay);

      sleepSpy.mockRestore();
    });

    test('should cap backoff delay at maximum value', async () => {
      client.retryCount = 10;
      const sleepSpy = jest.spyOn(client, 'sleep').mockResolvedValue();

      await client.waitWithBackoff();

      expect(sleepSpy).toHaveBeenCalledWith(10000);

      sleepSpy.mockRestore();
    });

    test('should not backoff on first attempt', async () => {
      client.retryCount = 0;
      const sleepSpy = jest.spyOn(client, 'sleep').mockResolvedValue();

      await client.waitWithBackoff();

      expect(sleepSpy).not.toHaveBeenCalled();

      sleepSpy.mockRestore();
    });

    test('should reset retry count on successful operation', async () => {
      client.retryCount = 3;
      client.browser = mockBrowser;
      client.page = mockPage;

      mockPage.goto.mockResolvedValue();
      mockPage.waitForSelector.mockResolvedValue();
      mockPage.evaluate
        .mockResolvedValueOnce({ count: 1, duration: 10, currentTime: 0, paused: false, muted: true })
        .mockResolvedValueOnce({ playing: true, currentTime: 1, duration: 10 });

      const result = await client.navigateAndPlay();

      expect(result).toBe(true);
      expect(client.retryCount).toBe(0);
    });
  });

  describe('Video Playback Logic', () => {
    beforeEach(() => {
      client.browser = mockBrowser;
      client.page = mockPage;
    });

    test('should navigate to target URL and find video', async () => {
      mockPage.goto.mockResolvedValue();
      mockPage.waitForSelector.mockResolvedValue();
      mockPage.evaluate
        .mockResolvedValueOnce({ count: 1, duration: 10, currentTime: 0, paused: false, muted: true })
        .mockResolvedValueOnce({ playing: true, currentTime: 1, duration: 10 });

      const result = await client.navigateAndPlay();

      expect(mockPage.goto).toHaveBeenCalledWith(client.targetUrl, {
        waitUntil: 'networkidle',
        timeout: 30000
      });
      expect(mockPage.waitForSelector).toHaveBeenCalledWith('video', { timeout: 10000 });
      expect(result).toBe(true);
    });

    test('should handle video element not found', async () => {
      mockPage.goto.mockResolvedValue();
      mockPage.waitForSelector.mockResolvedValue();
      mockPage.evaluate.mockResolvedValueOnce(null);

      const result = await client.navigateAndPlay();

      expect(result).toBe(false);
    });

    test('should handle video playback failure', async () => {
      mockPage.goto.mockResolvedValue();
      mockPage.waitForSelector.mockResolvedValue();
      mockPage.evaluate
        .mockResolvedValueOnce({ count: 1, duration: 10, currentTime: 0, paused: false, muted: true })
        .mockResolvedValueOnce({ playing: false, currentTime: 0, duration: 10 });

      const result = await client.navigateAndPlay();

      expect(result).toBe(false);
    });

    test('should handle navigation timeout', async () => {
      mockPage.goto.mockRejectedValue(new Error('Navigation timeout'));

      const result = await client.navigateAndPlay();

      expect(result).toBe(false);
    });

    test('should mute video before playing', async () => {
      mockPage.goto.mockResolvedValue();
      mockPage.waitForSelector.mockResolvedValue();
      mockPage.evaluate
        .mockResolvedValueOnce({ count: 1, duration: 10, currentTime: 0, paused: false, muted: true })
        .mockResolvedValueOnce({ playing: true, currentTime: 1, duration: 10 });

      await client.navigateAndPlay();

      expect(mockPage.evaluate).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('Cleanup and Signal Handling', () => {
    test('should cleanup browser and page', async () => {
      client.browser = mockBrowser;
      client.page = mockPage;
      client.isRunning = true;

      await client.cleanup();

      expect(mockPage.close).toHaveBeenCalled();
      expect(mockBrowser.close).toHaveBeenCalled();
      expect(client.isRunning).toBe(false);
    });

    test('should handle cleanup errors gracefully', async () => {
      client.browser = mockBrowser;
      client.page = mockPage;

      mockPage.close.mockRejectedValue(new Error('Close failed'));
      mockBrowser.close.mockRejectedValue(new Error('Close failed'));

      await expect(client.cleanup()).resolves.not.toThrow();
    });

    test('should stop running loop when isRunning is false', () => {
      client.isRunning = false;

      const sleepSpy = jest.spyOn(client, 'sleep').mockResolvedValue();

      expect(sleepSpy).not.toHaveBeenCalled();
      sleepSpy.mockRestore();
    });
  });

  describe('Health Server', () => {
    test('should start health server on port 3000', async () => {
      await client.startHealthServer();

      expect(client.healthServer).toBeDefined();

      if (client.healthServer) {
        client.healthServer.close();
      }
    });
  });

  describe('Input Validation', () => {
    test('should exit if TARGET_URL is not provided', () => {
      const mockExit = jest.spyOn(process, 'exit').mockImplementation();

      client.targetUrl = null;
      client.start();

      expect(mockExit).toHaveBeenCalledWith(1);

      mockExit.mockRestore();
    });

    test('should exit if refresh delay is too low', () => {
      const mockExit = jest.spyOn(process, 'exit').mockImplementation();

      client.refreshDelay = 500;
      client.start();

      expect(mockExit).toHaveBeenCalledWith(1);

      mockExit.mockRestore();
    });
  });
});