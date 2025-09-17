#!/usr/bin/env node

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const port = process.env.PORT || 8080;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
    <title>Video Playback Test Page</title>
    <meta charset="utf-8">
    <style>
        body {
            font-family: Arial, sans-serif;
            background-color: #f0f0f0;
            margin: 0;
            padding: 20px;
        }
        .container {
            max-width: 800px;
            margin: 0 auto;
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        video {
            width: 100%;
            height: auto;
            background: #000;
        }
        .info {
            margin-top: 20px;
            padding: 15px;
            background: #e8f4f8;
            border-radius: 5px;
        }
        .metrics {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 10px;
            margin-top: 20px;
        }
        .metric {
            background: #f8f9fa;
            padding: 10px;
            border-radius: 5px;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Video Playback Testbed</h1>
        <video id="testVideo" controls autoplay muted loop>
            <source src="/test-video.mp4" type="video/mp4">
            <source src="/test-video.webm" type="video/webm">
            Your browser does not support the video tag.
        </video>

        <div class="info">
            <h3>Test Information</h3>
            <p><strong>Video Duration:</strong> <span id="duration">Loading...</span></p>
            <p><strong>Current Time:</strong> <span id="currentTime">0</span></p>
            <p><strong>Playback State:</strong> <span id="playbackState">Loading...</span></p>
            <p><strong>Page Load Time:</strong> <span id="loadTime">${new Date().toISOString()}</span></p>
        </div>

        <div class="metrics">
            <div class="metric">
                <strong>Play Events</strong><br>
                <span id="playCount">0</span>
            </div>
            <div class="metric">
                <strong>Pause Events</strong><br>
                <span id="pauseCount">0</span>
            </div>
            <div class="metric">
                <strong>Ended Events</strong><br>
                <span id="endedCount">0</span>
            </div>
            <div class="metric">
                <strong>Error Events</strong><br>
                <span id="errorCount">0</span>
            </div>
        </div>
    </div>

    <script>
        const video = document.getElementById('testVideo');
        const duration = document.getElementById('duration');
        const currentTime = document.getElementById('currentTime');
        const playbackState = document.getElementById('playbackState');

        let playCount = 0;
        let pauseCount = 0;
        let endedCount = 0;
        let errorCount = 0;

        function updateMetrics() {
            document.getElementById('playCount').textContent = playCount;
            document.getElementById('pauseCount').textContent = pauseCount;
            document.getElementById('endedCount').textContent = endedCount;
            document.getElementById('errorCount').textContent = errorCount;
        }

        video.addEventListener('loadedmetadata', () => {
            duration.textContent = video.duration.toFixed(2) + ' seconds';
            playbackState.textContent = video.paused ? 'Paused' : 'Playing';
        });

        video.addEventListener('timeupdate', () => {
            currentTime.textContent = video.currentTime.toFixed(2) + ' seconds';
        });

        video.addEventListener('play', () => {
            playCount++;
            playbackState.textContent = 'Playing';
            updateMetrics();
            console.log('Video play event', { time: video.currentTime, count: playCount });
        });

        video.addEventListener('pause', () => {
            pauseCount++;
            playbackState.textContent = 'Paused';
            updateMetrics();
            console.log('Video pause event', { time: video.currentTime, count: pauseCount });
        });

        video.addEventListener('ended', () => {
            endedCount++;
            playbackState.textContent = 'Ended';
            updateMetrics();
            console.log('Video ended event', { count: endedCount });
        });

        video.addEventListener('error', (e) => {
            errorCount++;
            playbackState.textContent = 'Error';
            updateMetrics();
            console.error('Video error event', { error: e, count: errorCount });
        });

        video.addEventListener('canplay', () => {
            console.log('Video can play', { duration: video.duration });
        });

        setInterval(() => {
            if (!video.paused) {
                console.log('Video playing', {
                    currentTime: video.currentTime,
                    duration: video.duration,
                    buffered: video.buffered.length > 0 ? video.buffered.end(0) : 0
                });
            }
        }, 5000);

        window.addEventListener('beforeunload', () => {
            console.log('Page unloading', {
                playCount,
                pauseCount,
                endedCount,
                errorCount,
                finalTime: video.currentTime
            });
        });
    </script>
</body>
</html>
  `);
});

app.get('/test-video.mp4', (req, res) => {
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', '1024');

  const videoData = Buffer.alloc(1024, 0);

  videoData.write('ftypisom', 0);
  videoData.writeUInt32BE(1024, 4);

  res.send(videoData);
});

app.get('/test-video.webm', (req, res) => {
  res.setHeader('Content-Type', 'video/webm');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', '1024');

  const videoData = Buffer.alloc(1024, 0);
  videoData.write('EBML', 0);

  res.send(videoData);
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/metrics', (req, res) => {
  res.json({
    requests: app.get('requestCount') || 0,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    timestamp: new Date().toISOString()
  });
});

app.use((req, res, next) => {
  const count = app.get('requestCount') || 0;
  app.set('requestCount', count + 1);
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Mock video server running on port ${port}`);
  console.log(`Access at: http://localhost:${port}`);
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});

module.exports = app;