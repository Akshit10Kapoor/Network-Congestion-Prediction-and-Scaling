const config = require('../config/config');
const logger = require('../utils/logger');

class RequestQueue {
  constructor() {
    this.queue = null;
    this.redisReady = false;
    this.maxQueueSize = config.QUEUE.MAX_SIZE;
    this.isQueueActive = false;
    this.activationThreshold = config.QUEUE.ACTIVATION_THRESHOLD;

    // Try to initialize Bull queue; fall back to no-op if Redis unavailable
    this._initQueue();

    logger.info('Request Queue initialized');
  }

  _initQueue() {
    let Bull;
    try {
      Bull = require('bull');
    } catch (e) {
      logger.warn('Bull module not available — request queuing disabled');
      return;
    }

    try {
      this.queue = new Bull('request-queue', {
        redis: {
          host: config.QUEUE.REDIS_HOST,
          port: config.QUEUE.REDIS_PORT,
          // Short timeouts so startup isn't delayed if Redis is absent
          connectTimeout: 3000,
          maxRetriesPerRequest: 1,
          enableReadyCheck: false,
          lazyConnect: true,
        },
      });

      // Listen for successful connection
      this.queue.client.on('ready', () => {
        this.redisReady = true;
        logger.info('Redis connected — request queue ready');
      });

      this.queue.client.on('error', (err) => {
        if (this.redisReady) {
          logger.warn(`Redis connection lost: ${err.message}`);
        }
        this.redisReady = false;
      });

      // Process queued items (tracking only — actual processing is pass-through design)
      this.queue.process(async (job) => {
        logger.debug(`Queue job processed: ${job.data.path}`);
        return job.data;
      }).catch(() => {}); // Suppress if Redis not available

      this.queue.on('active', () => this.updateQueueLength());
      this.queue.on('completed', () => this.updateQueueLength());
      this.queue.on('error', (err) => logger.debug(`Bull error: ${err.message}`));

    } catch (err) {
      logger.warn(`Could not initialize Bull queue: ${err.message} — queuing disabled`);
      this.queue = null;
    }
  }

  /**
   * Middleware to queue POST/PUT/PATCH requests during high congestion.
   * GET/HEAD requests always pass through (read-only; never block them).
   */
  middleware() {
    return async (req, res, next) => {
      // Always pass read-only or non-active-queue requests through
      if (!this.isQueueActive || !this.redisReady || !this.queue) {
        return next();
      }

      // Never queue GET/HEAD — they are idempotent and must respond immediately
      if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
        return next();
      }

      try {
        const queueSize = await this.queue.count();

        if (queueSize < this.maxQueueSize) {
          const job = await this.queue.add({
            path: req.path,
            method: req.method,
            body: req.body,
            timestamp: Date.now(),
          });

          logger.info(`Request queued: ${req.method} ${req.path} (Job: ${job.id})`);

          return res.status(202).json({
            message: 'Request accepted for processing',
            jobId: job.id,
            estimatedWait: Math.round(queueSize * 0.5),  // 0.5s per queued item
          });
        } else {
          logger.warn('Request rejected: queue full');
          return res.status(503).json({
            error: 'Service temporarily unavailable',
            reason: 'queue_full',
            retryAfter: 30,
          });
        }
      } catch (err) {
        // If queue fails, fall through to normal request handling
        logger.warn(`Queue error (passing through): ${err.message}`);
        return next();
      }
    };
  }

  /**
   * Activate or deactivate queue based on congestion level.
   */
  async adjustQueue(congestionLevel) {
    const shouldActivate = congestionLevel > this.activationThreshold;

    if (shouldActivate && !this.isQueueActive) {
      this.isQueueActive = true;
      logger.info('Request queue ACTIVATED');
    } else if (!shouldActivate && this.isQueueActive) {
      this.isQueueActive = false;
      logger.info('Request queue DEACTIVATED');
    }
  }

  /**
   * Update global queue length for metrics.
   */
  async updateQueueLength() {
    if (this.queue && this.redisReady) {
      try {
        const count = await this.queue.count();
        global.queueLength = count;
      } catch (_) {
        global.queueLength = 0;
      }
    }
  }

  /**
   * Get queue status.
   */
  async getStatus() {
    let size = 0;
    if (this.queue && this.redisReady) {
      try {
        size = await this.queue.count();
      } catch (_) {
        size = 0;
      }
    }

    return {
      active: this.isQueueActive,
      size,
      maxSize: this.maxQueueSize,
      redisConnected: this.redisReady,
    };
  }
}

// Singleton
const requestQueue = new RequestQueue();

module.exports = requestQueue;
