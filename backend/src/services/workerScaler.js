const cluster = require('cluster');
const config = require('../config/config');
const logger = require('../utils/logger');

class WorkerScaler {
  constructor() {
    this.minWorkers = config.CLUSTER.MIN_WORKERS;
    this.maxWorkers = config.CLUSTER.MAX_WORKERS;
    this.currentWorkers = 0;
    this.scalingCooldown = config.CLUSTER.SCALING_COOLDOWN;
    this.lastScaleTime = 0;
    this.targetWorkers = this.minWorkers;

    // Only available in master process
    this.isMaster = cluster.isMaster || cluster.isPrimary;

    if (!this.isMaster) {
      logger.warn('WorkerScaler initialized in worker process - scaling operations disabled');
    }

    logger.info(`Worker Scaler initialized (min: ${this.minWorkers}, max: ${this.maxWorkers})`);
  }

  /**
   * Scale workers based on congestion prediction
   * @param {Object} prediction - ML prediction result
   */
  async scale(prediction) {
    if (!this.isMaster) {
      return;  // Only master can scale
    }

    const now = Date.now();

    // Check cooldown period
    if (now - this.lastScaleTime < this.scalingCooldown) {
      logger.debug('Scaling operation skipped (cooldown period)');
      return;
    }

    // Calculate target workers based on congestion level
    const targetWorkers = this._calculateTargetWorkers(prediction.congestion_level);

    // Update global worker count for metrics
    this.currentWorkers = Object.keys(cluster.workers || {}).length;
    global.workerCount = this.currentWorkers;

    if (targetWorkers > this.currentWorkers) {
      await this._scaleUp(targetWorkers - this.currentWorkers, prediction);
    } else if (targetWorkers < this.currentWorkers) {
      await this._scaleDown(this.currentWorkers - targetWorkers, prediction);
    } else {
      logger.debug(`No scaling needed (current: ${this.currentWorkers}, target: ${targetWorkers})`);
    }

    this.lastScaleTime = now;
    this.targetWorkers = targetWorkers;
  }

  /**
   * Calculate target number of workers based on congestion level
   * @param {Number} congestionLevel - Congestion level (0.0 to 1.0)
   * @returns {Number} Target number of workers
   * @private
   */
  _calculateTargetWorkers(congestionLevel) {
    // Map congestion level to worker count
    // 0.0-0.25 → 2 workers (min)
    // 0.25-0.5 → 4 workers
    // 0.5-0.75 → 6 workers
    // 0.75-1.0 → 8 workers (max)

    const ratio = Math.max(0, Math.min(1, congestionLevel));  // Clamp to [0, 1]
    const target = Math.ceil(
      this.minWorkers + (this.maxWorkers - this.minWorkers) * ratio
    );

    return Math.max(this.minWorkers, Math.min(this.maxWorkers, target));
  }

  /**
   * Scale up by spawning new workers
   * @param {Number} count - Number of workers to spawn
   * @param {Object} prediction - Prediction that triggered scaling
   * @private
   */
  async _scaleUp(count, prediction) {
    logger.info(
      `Scaling UP: Spawning ${count} worker(s) ` +
      `(congestion: ${prediction.congestion_category} - ${(prediction.congestion_level * 100).toFixed(0)}%)`
    );

    for (let i = 0; i < count; i++) {
      const worker = cluster.fork();

      logger.info(`Worker spawned: PID ${worker.process.pid}`);

      // Update current count
      this.currentWorkers++;
      global.workerCount = this.currentWorkers;
    }

    logger.info(`Scale up complete. Total workers: ${this.currentWorkers}`);
  }

  /**
   * Scale down by killing excess workers
   * @param {Number} count - Number of workers to kill
   * @param {Object} prediction - Prediction that triggered scaling
   * @private
   */
  async _scaleDown(count, prediction) {
    logger.info(
      `Scaling DOWN: Terminating ${count} worker(s) ` +
      `(congestion: ${prediction.congestion_category} - ${(prediction.congestion_level * 100).toFixed(0)}%)`
    );

    const workers = Object.values(cluster.workers || {});
    let terminated = 0;

    for (let i = 0; i < count && i < workers.length; i++) {
      const worker = workers[i];

      if (worker) {
        logger.info(`Terminating worker: PID ${worker.process.pid}`);

        // Graceful shutdown
        worker.send('shutdown');

        // Force kill after timeout
        setTimeout(() => {
          if (!worker.isDead()) {
            logger.warn(`Force killing worker: PID ${worker.process.pid}`);
            worker.kill();
          }
        }, 5000);  // 5 second grace period

        terminated++;
        this.currentWorkers--;
        global.workerCount = this.currentWorkers;
      }
    }

    logger.info(`Scale down complete. Total workers: ${this.currentWorkers}`);
  }

  /**
   * Get current worker count
   * @returns {Number} Current number of workers
   */
  getCurrentWorkerCount() {
    if (this.isMaster) {
      return Object.keys(cluster.workers || {}).length;
    }
    return 0;
  }

  /**
   * Get scaling status
   * @returns {Object} Scaling status information
   */
  getStatus() {
    return {
      current_workers: this.getCurrentWorkerCount(),
      target_workers: this.targetWorkers,
      min_workers: this.minWorkers,
      max_workers: this.maxWorkers,
      last_scale_time: this.lastScaleTime,
      cooldown_remaining: Math.max(0, this.scalingCooldown - (Date.now() - this.lastScaleTime)),
    };
  }

  /**
   * Force scale to specific number of workers (for testing/debugging)
   * @param {Number} targetCount - Target worker count
   */
  async forceScale(targetCount) {
    if (!this.isMaster) {
      throw new Error('Only master process can scale workers');
    }

    const target = Math.max(this.minWorkers, Math.min(this.maxWorkers, targetCount));
    const current = this.getCurrentWorkerCount();

    logger.info(`Force scaling to ${target} workers (current: ${current})`);

    if (target > current) {
      await this._scaleUp(target - current, {
        congestion_category: 'manual',
        congestion_level: 0,
      });
    } else if (target < current) {
      await this._scaleDown(current - target, {
        congestion_category: 'manual',
        congestion_level: 0,
      });
    }

    this.lastScaleTime = Date.now();
  }
}

// Singleton instance
const workerScaler = new WorkerScaler();

module.exports = workerScaler;
