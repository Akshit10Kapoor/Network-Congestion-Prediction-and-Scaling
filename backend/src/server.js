const express = require('express');
const http = require('http');
const cors = require('cors');
const config = require('./config/config');
const logger = require('./utils/logger');
const metricsCollector = require('./services/metricsCollector');
const websocketService = require('./services/websocketService');
const rateLimiter = require('./middleware/rateLimiter');
const loadShedder = require('./middleware/loadShedder');
const requestQueue = require('./middleware/requestQueue');

function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // Initialize WebSocket service
  websocketService.initialize(httpServer);

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Request tracking middleware (runs on every request to track RPS/response time)
  app.use((req, res, next) => {
    const startTime = Date.now();

    metricsCollector.trackRequest();

    // Track response when finished
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      const isError = res.statusCode >= 400;
      metricsCollector.trackResponse(duration, isError);
    });

    next();
  });

  // Apply adaptive rate limiter
  app.use(rateLimiter.middleware());

  // Apply load shedder (drops low-priority requests during critical congestion)
  app.use(loadShedder.middleware());

  // Apply request queue (queues requests during high congestion)
  app.use(requestQueue.middleware());

  // Routes
  const apiRoutes = require('./routes/api');
  const simulationRoutes = require('./routes/simulation');

  app.use('/api', apiRoutes);
  app.use('/api/simulate', simulationRoutes);

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: Date.now(),
      worker: process.pid,
    });
  });

  // Root endpoint
  app.get('/', (req, res) => {
    res.json({
      name: 'Network Congestion Prediction Backend',
      version: '1.0.0',
      worker: process.pid,
    });
  });

  // Error handling middleware
  app.use((err, req, res, next) => {
    logger.error(`Error: ${err.message}`);
    res.status(500).json({
      error: 'Internal server error',
      message: err.message,
    });
  });

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({
      error: 'Not found',
      path: req.path,
    });
  });

  return { app, httpServer };
}

module.exports = createServer;
