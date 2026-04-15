const cluster = require('cluster');
const config = require('../config/config');
const logger = require('../utils/logger');
const mlClient = require('../services/mlClient');
const metricsCollector = require('../services/metricsCollector');
const rateLimiter = require('../middleware/rateLimiter');
const requestQueue = require('../middleware/requestQueue');
const loadShedder = require('../middleware/loadShedder');
const workerScaler = require('../services/workerScaler');

class CongestionController {
  constructor() {
    this.predictionInterval = config.METRICS.PREDICTION_INTERVAL;
    this.intervalId = null;
    this.lastPrediction = null;

    logger.info('Congestion Controller initialized');
  }

  /**
   * Start the prediction and adjustment loop
   */
  start() {
    if (this.intervalId) {
      logger.warn('Congestion controller already running');
      return;
    }

    logger.info(`Starting congestion controller (interval: ${this.predictionInterval}ms)`);

    // Run first prediction immediately (instead of waiting for first interval)
    setTimeout(() => this._runPredictionCycle(), 1000);

    this.intervalId = setInterval(async () => {
      await this._runPredictionCycle();
    }, this.predictionInterval);
  }

  /**
   * Stop the prediction loop
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('Congestion controller stopped');
    }
  }

  /**
   * Broadcast an event to all workers via IPC (workers relay to WebSocket clients)
   * @param {String} event - Event name
   * @param {Object} data - Data to broadcast
   * @private
   */
  _broadcastToWorkers(event, data) {
    if (!cluster.isMaster && !cluster.isPrimary) return;

    for (const id in cluster.workers) {
      try {
        cluster.workers[id].send({ type: 'ws-broadcast', event, data });
      } catch (e) {
        // Worker may have died
      }
    }
  }

  /**
   * Run a single prediction cycle
   * @private
   */
  async _runPredictionCycle() {
    try {
      // Get historical metrics
      const metricsHistory = metricsCollector.getHistoricalMetrics(60);

      // Lower threshold: allow prediction with fewer data points for faster response
      if (metricsHistory.length < 5) {
        logger.debug(`Insufficient metrics for prediction (have ${metricsHistory.length}, need 5)`);
        return;
      }

      // Get current metrics for the adjustment log
      const currentMetrics = metricsCollector.getCurrentMetrics();

      // Get prediction from ML service
      const prediction = await mlClient.predict(metricsHistory);
      this.lastPrediction = prediction;

      // Scale workers based on prediction
      await workerScaler.scale(prediction);

      // Apply all adjustment mechanisms (rate limiting, queue, load shedding)
      await this._applyAdjustments(prediction, currentMetrics);

      // Broadcast prediction to frontend via workers
      this._broadcastToWorkers('prediction', prediction);

      const workerCount = Object.keys(cluster.workers || {}).length;
      logger.info(
        `Prediction: ${prediction.congestion_category.toUpperCase()} ` +
        `(${(prediction.congestion_level * 100).toFixed(0)}%) | ` +
        `Predicted RPS: ${prediction.predicted_rps.toFixed(0)} | ` +
        `Workers: ${workerCount} | ` +
        `Response Time: ${currentMetrics.avg_response_time}ms`
      );

    } catch (error) {
      logger.error(`Error in prediction cycle: ${error.message}`);
    }
  }

  /**
   * Apply backend adjustments based on prediction
   * @param {Object} prediction - ML prediction result
   * @param {Object} currentMetrics - Current metrics snapshot
   * @private
   */
  async _applyAdjustments(prediction, currentMetrics) {
    const { congestion_level, congestion_category } = prediction;

    // 1. Adjust rate limiting
    rateLimiter.adjustLimit(congestion_category);

    // 2. Adjust request queue
    await requestQueue.adjustQueue(congestion_level);

    // 3. Adjust load shedding
    loadShedder.adjustShedding(congestion_level);

    // Create adjustment log with richer data
    const workerCount = Object.keys(cluster.workers || {}).length;
    const adjustmentLog = {
      timestamp: Date.now(),
      prediction: {
        congestion_level: prediction.congestion_level,
        congestion_category: prediction.congestion_category,
        predicted_rps: prediction.predicted_rps,
        confidence: prediction.confidence,
      },
      currentMetrics: {
        requests_per_second: currentMetrics.requests_per_second,
        avg_response_time: currentMetrics.avg_response_time,
        cpu_usage: currentMetrics.cpu_usage,
      },
      actions: {
        rateLimit: rateLimiter.getStatus(),
        queue: await requestQueue.getStatus(),
        loadShedding: loadShedder.getStatus(),
        workers: workerCount,
      },
    };

    // Broadcast adjustment log to frontend via workers
    this._broadcastToWorkers('backend-adjustment', adjustmentLog);
  }

  /**
   * Get current controller status
   */
  async getStatus() {
    return {
      running: this.intervalId !== null,
      lastPrediction: this.lastPrediction,
      rateLimiter: rateLimiter.getStatus(),
      queue: await requestQueue.getStatus(),
      loadShedding: loadShedder.getStatus(),
      workers: global.workerCount || 0,
    };
  }
}

module.exports = CongestionController;
