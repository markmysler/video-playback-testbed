#!/usr/bin/env node

const { chromium } = require('playwright');
const express = require('express');

class VideoPlaybackClient {
  constructor() {
    this.targetUrl = process.env.TARGET_URL;
    this.refreshDelay = parseInt(process.env.REFRESH_DELAY_MS) || 30000;
    this.browser = null;
    this.page = null;
    this.isRunning = false;
    this.healthServer = null;
    this.retryCount = 0;
    this.maxRetries = 5;
    this.baseRetryDelay = 1000;

    // Anti-detection randomization
    this.userAgent = this.getRandomUserAgent();
    this.viewport = this.getRandomViewport();
    this.locale = this.getRandomLocale();
    this.timezone = this.getRandomTimezone();
  }

  getRandomUserAgent() {
    const userAgents = [
      // Desktop Chrome
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',

      // Desktop Firefox
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0',
      'Mozilla/5.0 (X11; Linux x86_64; rv:123.0) Gecko/20100101 Firefox/123.0',

      // Desktop Safari
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2.1 Safari/605.1.15',

      // Mobile iPhone
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',

      // Mobile Android Chrome
      'Mozilla/5.0 (Linux; Android 14; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; Android 12; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36',

      // Tablet iPad
      'Mozilla/5.0 (iPad; CPU OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPad; CPU OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'
    ];
    return userAgents[Math.floor(Math.random() * userAgents.length)];
  }

  getRandomViewport() {
    const viewports = [
      // Desktop resolutions
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1536, height: 864 },
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },

      // Mobile resolutions
      { width: 375, height: 667 },  // iPhone SE
      { width: 414, height: 896 },  // iPhone 11
      { width: 393, height: 852 },  // iPhone 14
      { width: 360, height: 640 },  // Android
      { width: 412, height: 915 },  // Pixel

      // Tablet resolutions
      { width: 768, height: 1024 }, // iPad
      { width: 820, height: 1180 }, // iPad Air
      { width: 1024, height: 1366 } // iPad Pro
    ];
    return viewports[Math.floor(Math.random() * viewports.length)];
  }

  getRandomLocale() {
    const locales = ['en-US', 'en-GB', 'en-CA', 'en-AU', 'fr-FR', 'de-DE', 'es-ES', 'pt-BR', 'ja-JP'];
    return locales[Math.floor(Math.random() * locales.length)];
  }

  getRandomTimezone() {
    const timezones = [
      'America/New_York', 'America/Los_Angeles', 'America/Chicago', 'America/Denver',
      'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Australia/Sydney'
    ];
    return timezones[Math.floor(Math.random() * timezones.length)];
  }

  randomDelay(min = 500, max = 3000) {
    return new Promise(resolve => {
      setTimeout(resolve, Math.random() * (max - min) + min);
    });
  }

  async simulateHumanBehavior() {
    try {
      // Random mouse movements to simulate human behavior
      const movements = Math.floor(Math.random() * 3) + 2; // 2-4 movements

      for (let i = 0; i < movements; i++) {
        const x = Math.floor(Math.random() * this.viewport.width);
        const y = Math.floor(Math.random() * this.viewport.height);

        await this.page.mouse.move(x, y, {
          steps: Math.floor(Math.random() * 5) + 3 // 3-7 steps for natural movement
        });

        await this.randomDelay(200, 800);
      }

      // Sometimes scroll randomly
      if (Math.random() > 0.7) {
        const scrollY = Math.floor(Math.random() * 500) + 100;
        await this.page.evaluate((scrollY) => {
          window.scrollBy(0, scrollY);
        }, scrollY);

        await this.randomDelay(500, 1500);

        // Scroll back up sometimes
        if (Math.random() > 0.5) {
          await this.page.evaluate(() => {
            window.scrollTo(0, 0);
          });
        }
      }

      // Sometimes click on empty areas (but not too often)
      if (Math.random() > 0.9) {
        const x = Math.floor(Math.random() * this.viewport.width);
        const y = Math.floor(Math.random() * this.viewport.height);

        try {
          await this.page.mouse.click(x, y);
          await this.randomDelay(100, 300);
        } catch (error) {
          // Ignore click errors, might have clicked on something that caused navigation
        }
      }

    } catch (error) {
      // Don't log mouse simulation errors, just continue
    }
  }

  log(level, message, data = {}) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      clientId: process.env.HOSTNAME || 'unknown',
      ...data
    };
    console.log(JSON.stringify(logEntry));
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async startHealthServer() {
    const app = express();
    app.get('/health', (req, res) => {
      res.json({
        status: this.isRunning ? 'healthy' : 'unhealthy',
        targetUrl: this.targetUrl,
        refreshDelay: this.refreshDelay,
        uptime: process.uptime()
      });
    });

    this.healthServer = app.listen(3000, () => {
      this.log('info', 'Health server started on port 3000');
    });
  }

  async initializeBrowser() {
    try {
      this.log('info', 'Launching browser');
      this.browser = await chromium.launch({
        headless: true,
        executablePath: '/usr/bin/chromium-browser',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--autoplay-policy=no-user-gesture-required',
          '--disable-features=TranslateUI',
          '--disable-ipc-flooding-protection',
          '--disable-gpu',
          '--disable-software-rasterizer',
          '--disable-accelerated-2d-canvas',
          '--disable-accelerated-jpeg-decoding',
          '--disable-accelerated-mjpeg-decode',
          '--disable-accelerated-video-decode',
          '--disable-gpu-sandbox',
          '--memory-pressure-off',
          '--max_old_space_size=200',
          '--disable-web-security',
          '--disable-blink-features=AutomationControlled',
          '--disable-extensions-http-throttling',
          `--lang=${this.locale}`
        ]
      });

      this.page = await this.browser.newPage();

      // Set random viewport
      await this.page.setViewportSize(this.viewport);

      // Set randomized headers
      await this.page.setExtraHTTPHeaders({
        'User-Agent': this.userAgent,
        'Accept-Language': `${this.locale},en;q=0.9`,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
        'DNT': Math.random() > 0.5 ? '1' : '0',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      });

      // Set timezone
      await this.page.emulateTimezone(this.timezone);

      // Override navigator properties to avoid detection
      await this.page.addInitScript(() => {
        // Remove webdriver property
        delete navigator.__proto__.webdriver;

        // Override plugins
        Object.defineProperty(navigator, 'plugins', {
          get: () => [1, 2, 3, 4, 5]
        });

        // Override languages
        Object.defineProperty(navigator, 'languages', {
          get: () => ['en-US', 'en']
        });

        // Override permissions
        const originalQuery = window.navigator.permissions.query;
        window.navigator.permissions.query = (parameters) => (
          parameters.name === 'notifications' ?
            Promise.resolve({ state: Notification.permission }) :
            originalQuery(parameters)
        );

        // Random canvas fingerprint
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type) {
          const context = getContext.call(this, type);
          if (type === '2d') {
            const imageData = context.getImageData;
            context.getImageData = function(...args) {
              const data = imageData.apply(context, args);
              for (let i = 0; i < data.data.length; i += 4) {
                data.data[i] += Math.floor(Math.random() * 10) - 5;
                data.data[i + 1] += Math.floor(Math.random() * 10) - 5;
                data.data[i + 2] += Math.floor(Math.random() * 10) - 5;
              }
              return data;
            };
          }
          return context;
        };
      });

      this.log('info', 'Browser initialized successfully', {
        userAgent: this.userAgent.substring(0, 50) + '...',
        viewport: `${this.viewport.width}x${this.viewport.height}`,
        locale: this.locale,
        timezone: this.timezone
      });
      return true;
    } catch (error) {
      this.log('error', 'Failed to initialize browser', { error: error.message });
      return false;
    }
  }

  async navigateAndPlay() {
    try {
      this.log('info', 'Navigating to target URL', { url: this.targetUrl });

      // Random delay before navigation (simulate user thinking)
      await this.randomDelay(500, 2000);

      await this.page.goto(this.targetUrl, {
        waitUntil: 'networkidle',
        timeout: 30000
      });

      this.log('info', 'Page loaded, waiting for video element');

      // Simulate human-like mouse movement
      await this.simulateHumanBehavior();

      // Random delay before looking for video
      await this.randomDelay(1000, 3000);

      await this.page.waitForSelector('video', { timeout: 10000 });

      const videoInfo = await this.page.evaluate(() => {
        const videos = document.querySelectorAll('video');
        if (videos.length === 0) return null;

        const video = videos[0];
        video.muted = true;

        return {
          count: videos.length,
          duration: video.duration,
          currentTime: video.currentTime,
          paused: video.paused,
          muted: video.muted
        };
      });

      if (!videoInfo) {
        throw new Error('No video element found');
      }

      this.log('info', 'Video element found', videoInfo);

      await this.page.evaluate(() => {
        const video = document.querySelector('video');
        if (video) {
          video.muted = true;
          return video.play();
        }
      });

      await this.sleep(1000);

      const playbackStatus = await this.page.evaluate(() => {
        const video = document.querySelector('video');
        return video ? {
          playing: !video.paused,
          currentTime: video.currentTime,
          duration: video.duration
        } : null;
      });

      this.log('info', 'Video playback status', playbackStatus);

      if (playbackStatus && playbackStatus.playing) {
        this.log('info', 'Video playing successfully');
        this.retryCount = 0;
        return true;
      } else {
        throw new Error('Video failed to start playing');
      }

    } catch (error) {
      this.log('error', 'Navigation or playback failed', {
        error: error.message,
        retryCount: this.retryCount
      });
      return false;
    }
  }

  async waitWithBackoff() {
    if (this.retryCount > 0) {
      const backoffDelay = Math.min(
        this.baseRetryDelay * Math.pow(2, this.retryCount - 1),
        10000
      );
      this.log('info', 'Applying exponential backoff', {
        backoffDelay,
        retryCount: this.retryCount
      });
      await this.sleep(backoffDelay);
    }
  }

  async playbackLoop() {
    this.isRunning = true;
    this.log('info', 'Starting playback loop');

    while (this.isRunning) {
      try {
        await this.waitWithBackoff();

        const success = await this.navigateAndPlay();

        if (success) {
          this.log('info', 'Waiting for refresh delay', {
            refreshDelay: this.refreshDelay
          });
          await this.sleep(this.refreshDelay);
          this.log('info', 'Refreshing page');
        } else {
          this.retryCount++;
          if (this.retryCount >= this.maxRetries) {
            this.log('error', 'Max retries exceeded, resetting browser');
            await this.cleanup();
            await this.sleep(5000);
            await this.initializeBrowser();
            this.retryCount = 0;
          }
        }

      } catch (error) {
        this.log('error', 'Unexpected error in playback loop', {
          error: error.message
        });
        this.retryCount++;
        await this.sleep(2000);
      }
    }
  }

  async cleanup() {
    this.log('info', 'Starting cleanup');
    this.isRunning = false;

    if (this.page) {
      try {
        await this.page.close();
        this.log('info', 'Page closed');
      } catch (error) {
        this.log('warn', 'Error closing page', { error: error.message });
      }
    }

    if (this.browser) {
      try {
        await this.browser.close();
        this.log('info', 'Browser closed');
      } catch (error) {
        this.log('warn', 'Error closing browser', { error: error.message });
      }
    }

    if (this.healthServer) {
      this.healthServer.close(() => {
        this.log('info', 'Health server closed');
      });
    }
  }

  async start() {
    if (!this.targetUrl) {
      this.log('error', 'TARGET_URL environment variable is required');
      process.exit(1);
    }

    if (this.refreshDelay < 1000) {
      this.log('error', 'REFRESH_DELAY_MS must be at least 1000ms');
      process.exit(1);
    }

    this.log('info', 'Client starting', {
      targetUrl: this.targetUrl,
      refreshDelay: this.refreshDelay
    });

    process.on('SIGTERM', async () => {
      this.log('info', 'Received SIGTERM, shutting down gracefully');
      await this.cleanup();
      process.exit(0);
    });

    process.on('SIGINT', async () => {
      this.log('info', 'Received SIGINT, shutting down gracefully');
      await this.cleanup();
      process.exit(0);
    });

    await this.startHealthServer();

    const browserInitialized = await this.initializeBrowser();
    if (!browserInitialized) {
      this.log('error', 'Failed to initialize browser, exiting');
      process.exit(1);
    }

    await this.playbackLoop();
  }
}

if (require.main === module) {
  const client = new VideoPlaybackClient();
  client.start().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = VideoPlaybackClient;
