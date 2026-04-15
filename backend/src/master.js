const cluster = require('cluster');
const os = require('os');
const config = require('./config/config');
const logger = require('./utils/logger');
const metricsCollector = require('./services/metricsCollector');
const workerScaler = require('./services/workerScaler');
const mlClient = require('./services/mlClient');

if (cluster.isMaster || cluster.isPrimary) {
  logger.info('='.repeat(60));
  logger.info('NETWORK CONGESTION PREDICTION SYSTEM - MASTER PROCESS');
  logger.info('='.repeat(60));
  logger.info(`Master process started: PID ${process.pid}`);
  logger.info(`CPUs available: ${os.cpus().length}`);
  logger.info(`Worker range: ${config.CLUSTER.MIN_WORKERS}-${config.CLUSTER.MAX_WORKERS}`);

  // Start metrics collection
  metricsCollector.start();
  logger.info('Metrics collection started');

  // Fork initial workers
  const initialWorkers = config.CLUSTER.MIN_WORKERS;
  logger.info(`Spawning ${initialWorkers} initial workers...`);

  for (let i = 0; i < initialWorkers; i++) {
    const worker = cluster.fork();
    logger.info(`Worker ${i + 1} spawned: PID ${worker.process.pid}`);
  }

  // Update worker count
  global.workerCount = Object.keys(cluster.workers).length;

  // --- Simulation logic moved to master ---
  global.activeSimulation = null;
  let simulationTimer = null;

  function stopSimulation() {
    if (simulationTimer) {
      clearInterval(simulationTimer);
      simulationTimer = null;
    }
    global.activeSimulation = null;
    metricsCollector.clearSimulatedMetrics();
  }

  function calculateDynamicResponseTime(rps, workerCount) {
    if (rps <= 0) return 10;
    const baseRT = 20;
    const loadPerWorker = rps / Math.max(1, workerCount);
    const loadFactor = Math.pow(loadPerWorker / 50, 1.5);
    const jitter = 1 + (Math.random() - 0.5) * 0.2;
    const responseTime = Math.round((baseRT + loadFactor * 50) * jitter);
    return Math.max(10, Math.min(2000, responseTime));
  }

  function calculateRPS(pattern, elapsed, totalDuration) {
    const patternConfig = config.SIMULATION.PATTERNS[pattern.toUpperCase()];
    if (!patternConfig) return 50;

    switch (pattern.toLowerCase()) {
      case 'normal':
        return patternConfig.BASE_RATE + (Math.random() - 0.5) * patternConfig.VARIATION * 2;
      case 'gradual_increase':
        const progress = elapsed / totalDuration;
        return patternConfig.START_RATE + (patternConfig.END_RATE - patternConfig.START_RATE) * progress;
      case 'spike':
        if (elapsed >= 15 && elapsed <= 45) {
          return patternConfig.SPIKE_RATE;
        }
        return patternConfig.BASE_RATE;
      case 'burst':
        const burstProgress = elapsed % patternConfig.BURST_INTERVAL;
        if (burstProgress <= patternConfig.BURST_DURATION) {
          return patternConfig.BURST_RATE;
        }
        return patternConfig.BASE_RATE;
      default:
        return 50;
    }
  }

  function runSimulation(pattern, duration) {
    if (global.activeSimulation) {
      stopSimulation();
    }
    const startTime = Date.now();
    const endTime = startTime + (duration * 1000);

    global.activeSimulation = {
      pattern: pattern,
      duration: duration,
      startTime: startTime,
    };

    simulationTimer = setInterval(() => {
      if (Date.now() >= endTime || !global.activeSimulation) {
        logger.info(`Traffic simulation complete: ${pattern}`);
        stopSimulation();
        return;
      }

      const elapsed = (Date.now() - startTime) / 1000;
      const rps = calculateRPS(pattern, elapsed, duration);
      const syntheticRequests = Math.floor(rps);
      const workerCount = global.workerCount || 2;
      const responseTime = calculateDynamicResponseTime(rps, workerCount);

      metricsCollector.injectSimulatedMetrics(syntheticRequests, responseTime);
      logger.info(`Simulation: ${pattern} - ${syntheticRequests} RPS, ${responseTime}ms RT, ${workerCount} workers (elapsed: ${elapsed.toFixed(0)}s)`);
    }, 1000);
  }

  // Listen for IPC messages from workers (simulation metrics/control)
  cluster.on('message', (worker, message) => {
    if (!message || !message.type) return;

    if (message.type === 'simulation-metrics') {
      // Legacy worker simulation messages (can be removed if all works)
      const { rps, responseTime } = message.data;
      metricsCollector.injectSimulatedMetrics(rps, responseTime);
    }

    if (message.type === 'simulation-stop') {
      stopSimulation();
    }
    
    if (message.type === 'simulation-start') {
      runSimulation(message.data.pattern, message.data.duration);
    }
  });

  // Handle worker exit
  cluster.on('exit', (worker, code, signal) => {
    logger.warn(`Worker ${worker.process.pid} died (code: ${code}, signal: ${signal})`);

    // Update worker count
    global.workerCount = Object.keys(cluster.workers || {}).length;

    // Only respawn if below minimum workers (avoid respawning after intentional scale-down)
    const currentWorkers = Object.keys(cluster.workers || {}).length;
    if (currentWorkers < config.CLUSTER.MIN_WORKERS) {
      logger.info(`Below minimum workers (${currentWorkers}/${config.CLUSTER.MIN_WORKERS}), respawning...`);
      const newWorker = cluster.fork();
      logger.info(`New worker spawned: PID ${newWorker.process.pid}`);
      global.workerCount = Object.keys(cluster.workers || {}).length;
    }
  });

  // Handle worker online
  cluster.on('online', (worker) => {
    logger.info(`Worker ${worker.process.pid} is online`);
  });

  // Start ML prediction loop
  let congestionController = null;

  setTimeout(async () => {
    logger.info('Starting congestion prediction and auto-scaling...');

    // Import congestion controller (requires delay for worker initialization)
    const CongestionController = require('./controllers/congestionController');
    congestionController = new CongestionController();

    // Start the prediction loop (handles predictions, adjustments, and broadcasting)
    congestionController.start();

    logger.info('Congestion controller started');

    // Broadcast master's metrics to workers every second (workers relay to WebSocket clients)
    setInterval(() => {
      const currentMetrics = metricsCollector.getCurrentMetrics();
      // Update worker count from cluster
      currentMetrics.active_workers = Object.keys(cluster.workers || {}).length;
      currentMetrics.activeSimulation = global.activeSimulation || null;

      for (const id in cluster.workers) {
        try {
          cluster.workers[id].send({ type: 'metrics-broadcast', data: currentMetrics });
        } catch (e) {
          // Worker may have died
        }
      }
    }, 1000);

  }, 5000);  // Wait 5 seconds for workers to start

  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully...');

    // Stop accepting new connections
    for (const id in cluster.workers) {
      cluster.workers[id].send('shutdown');
    }

    setTimeout(() => {
      process.exit(0);
    }, 10000);  // Force exit after 10 seconds
  });

  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully...');

    for (const id in cluster.workers) {
      cluster.workers[id].kill();
    }

    process.exit(0);
  });

  logger.info('Master process initialization complete');
  logger.info('System ready for traffic');

} else {
  // Worker process - start actual server
  require('./worker');
}
