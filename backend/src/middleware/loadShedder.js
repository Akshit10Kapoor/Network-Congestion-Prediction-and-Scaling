const config = require('../config/config');
const logger = require('../utils/logger');

class LoadShedder {
  constructor() {
    this.priorities = config.LOAD_SHEDDING.PRIORITIES;
    this.sheddingThreshold = config.LOAD_SHEDDING.THRESHOLD;
    this.isSheddingActive = false;
    this.currentCongestionLevel = 0;

    logger.info('Load Shedder initialized');
  }

  /**
   * Middleware to shed low-priority requests during critical congestion
   */
  middleware() {
    return (req, res, next) => {
      if (!this.isSheddingActive) {
        return next();  // Pass through if not shedding
      }

      const route = `${req.method} ${req.path}`;
      const priority = this._getRequestPriority(route);

      // Shed low-priority requests
      if (priority === 'LOW') {
        logger.warn(`Load shedding: Rejected ${route}`);

        return res.status(503).json({
          error: 'Service temporarily unavailable',
          reason: 'load_shedding',
          priority: 'low',
          retryAfter: 30,
        });
      }

      next();
    };
  }

  /**
   * Adjust load shedding based on congestion level
   * @param {Number} congestionLevel - Current congestion level (0.0-1.0)
   */
  adjustShedding(congestionLevel) {
    this.currentCongestionLevel = congestionLevel;
    const shouldShed = congestionLevel > this.sheddingThreshold;

    if (shouldShed && !this.isSheddingActive) {
      this.isSheddingActive = true;
      logger.warn(`Load shedding ACTIVATED (congestion: ${(congestionLevel * 100).toFixed(0)}%)`);
    } else if (!shouldShed && this.isSheddingActive) {
      this.isSheddingActive = false;
      logger.info('Load shedding DEACTIVATED');
    }
  }

  /**
   * Get request priority based on route
   * @param {String} route - Request route (e.g., "GET /api/data")
   * @private
   */
  _getRequestPriority(route) {
    // Check high priority
    for (const highRoute of this.priorities.HIGH) {
      if (route.startsWith(highRoute)) {
        return 'HIGH';
      }
    }

    // Check medium priority
    for (const mediumRoute of this.priorities.MEDIUM) {
      if (route.startsWith(mediumRoute)) {
        return 'MEDIUM';
      }
    }

    // Check low priority
    for (const lowRoute of this.priorities.LOW) {
      if (route.startsWith(lowRoute)) {
        return 'LOW';
      }
    }

    return 'MEDIUM';  // Default to medium
  }

  /**
   * Get load shedding status
   */
  getStatus() {
    return {
      active: this.isSheddingActive,
      congestionLevel: this.currentCongestionLevel,
      threshold: this.sheddingThreshold,
    };
  }
}

// Singleton instance
const loadShedder = new LoadShedder();

module.exports = loadShedder;
