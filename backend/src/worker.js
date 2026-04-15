const config = require('./config/config');
const logger = require('./utils/logger');
const createServer = require('./server');

logger.info(`Worker process started: PID ${process.pid}`);

// Create and start server
const { app, httpServer } = createServer();

// Get websocketService after server is created (it's a singleton)
const websocketService = require('./services/websocketService');

const PORT = config.SERVER.PORT;

httpServer.listen(PORT, () => {
  logger.info(`Worker ${process.pid} listening on port ${PORT}`);
});

// Handle messages from master process
process.on('message', (msg) => {
  if (!msg || typeof msg !== 'object') {
    if (msg === 'shutdown') {
      logger.info(`Worker ${process.pid} received shutdown signal`);

      httpServer.close(() => {
        logger.info(`Worker ${process.pid} shut down gracefully`);
        process.exit(0);
      });

      setTimeout(() => {
        logger.warn(`Worker ${process.pid} forced shutdown`);
        process.exit(1);
      }, 5000);
    }
    return;
  }

  // Handle metrics broadcast from master
  if (msg.type === 'metrics-broadcast') {
    // Store worker count in global so simulation can use it for dynamic response time
    if (msg.data) {
      if (msg.data.active_workers) {
        global.workerCount = msg.data.active_workers;
      }
      if (msg.data.activeSimulation !== undefined) {
        global.activeSimulation = msg.data.activeSimulation;
      }
    }
    websocketService.broadcast('metrics', msg.data);
  }

  // Handle WebSocket broadcast relay from master (predictions, adjustment logs)
  if (msg.type === 'ws-broadcast') {
    websocketService.broadcast(msg.event, msg.data);
  }
});

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error(`Uncaught exception in worker ${process.pid}: ${error.message}`);
  logger.error(error.stack);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error(`Unhandled rejection in worker ${process.pid}: ${reason}`);
  process.exit(1);
});
