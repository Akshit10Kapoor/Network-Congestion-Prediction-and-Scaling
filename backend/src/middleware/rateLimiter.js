const rateLimit = require('express-rate-limit');
const config = require('../config/config');
const logger = require('../utils/logger');

class AdaptiveRateLimiter {
  constructor() {
    this.limits = config.RATE_LIMIT;
    this.currentLimit = this.limits.LOW;
    this.currentCategory = 'low';

    this.limiter = rateLimit({
      windowMs: 60 * 1000,  // 1 minute window
      max: (req) => this.currentLimit,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res) => {
        logger.warn(`Rate limit exceeded: ${req.ip}`);
        res.status(429).json({
          error: 'Too many requests',
          retryAfter: 60,
          category: this.currentCategory,
          limit: this.currentLimit,
        });
      },
    });
  }

  /**
   * Adjust rate limit based on congestion category
   * @param {String} category - Congestion category (low/medium/high/critical)
   */
  adjustLimit(category) {
    const newLimit = this.limits[category.toUpperCase()] || this.limits.LOW;

    if (newLimit !== this.currentLimit) {
      this.currentLimit = newLimit;
      this.currentCategory = category;

      logger.info(`Rate limit adjusted: ${category} (${newLimit} req/min)`);
    }
  }

  /**
   * Get middleware function
   * @returns {Function} Express middleware
   */
  middleware() {
    return this.limiter;
  }

  /**
   * Get current status
   * @returns {Object} Current rate limit status
   */
  getStatus() {
    return {
      category: this.currentCategory,
      limit: this.currentLimit,
    };
  }
}

// Singleton instance
const rateLimiter = new AdaptiveRateLimiter();

module.exports = rateLimiter;
