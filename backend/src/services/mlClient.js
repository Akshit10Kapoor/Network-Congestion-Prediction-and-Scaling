const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');

class MLClient {
  constructor() {
    this.serviceUrl = config.ML.SERVICE_URL;
    this.predictionHorizon = config.ML.PREDICTION_HORIZON;
    this.cache = {
      prediction: null,
      timestamp: 0,
    };
    this.cacheTTL = config.ML.CACHE_TTL;

    logger.info(`ML Client initialized with service URL: ${this.serviceUrl}`);
  }

  /**
   * Predict congestion level based on historical metrics
   * @param {Array} metricsHistory - Array of metric objects from last 60-120 seconds
   * @param {Number} horizon - How many seconds ahead to predict (default: 60)
   * @returns {Promise<Object>} Prediction result
   */
  async predict(metricsHistory, horizon = null) {
    try {
      // Check cache
      const now = Date.now();
      if (this.cache.prediction && (now - this.cache.timestamp) < this.cacheTTL) {
        logger.debug('Returning cached prediction');
        // Always return cache with a fresh timestamp so frontend merge matches
        return { ...this.cache.prediction, timestamp: now };
      }

      const predictionHorizon = horizon || this.predictionHorizon;

      logger.debug(`Requesting prediction for ${metricsHistory.length} metrics, ${predictionHorizon}s ahead`);

      const response = await axios.post(
        `${this.serviceUrl}/predict`,
        {
          metrics: metricsHistory,
          horizon: predictionHorizon,
        },
        {
          timeout: 5000,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      // Always stamp with current time so frontend timestamp merge works correctly
      const prediction = {
        ...response.data,
        timestamp: now,
      };

      // Cache the prediction
      this.cache.prediction = prediction;
      this.cache.timestamp = now;

      logger.info(
        `Prediction: ${prediction.congestion_category} (${(prediction.congestion_level * 100).toFixed(0)}%) - ` +
        `${prediction.predicted_rps.toFixed(1)} RPS`
      );

      return prediction;

    } catch (error) {
      logger.error(`Error getting prediction from ML service: ${error.message}`);

      // Return default low congestion if ML service is unavailable
      return this._getDefaultPrediction();
    }
  }

  /**
   * Trigger model retraining
   * @param {Number} hours - Number of hours of data to generate for training
   * @returns {Promise<Object>} Training result
   */
  async retrain(hours = 24) {
    try {
      logger.info(`Requesting model retraining with ${hours} hours of data...`);

      const response = await axios.post(
        `${this.serviceUrl}/train`,
        { hours },
        {
          timeout: 300000,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      logger.info('Model retraining completed successfully');

      // Clear cache after retraining
      this.cache.prediction = null;
      this.cache.timestamp = 0;

      return response.data;

    } catch (error) {
      logger.error(`Error retraining model: ${error.message}`);
      throw error;
    }
  }

  /**
   * Check ML service health
   * @returns {Promise<Object>} Health status
   */
  async checkHealth() {
    try {
      const response = await axios.get(
        `${this.serviceUrl}/health`,
        { timeout: 3000 }
      );

      return response.data;

    } catch (error) {
      logger.error(`ML service health check failed: ${error.message}`);
      return {
        status: 'unavailable',
        error: error.message,
      };
    }
  }

  /**
   * Get default prediction when ML service is unavailable
   * @private
   */
  _getDefaultPrediction() {
    return {
      congestion_level: 0.0,
      congestion_category: 'low',
      predicted_rps: 0,
      confidence: 0.0,
      timestamp: Date.now(),
      fallback: true,
    };
  }

  /**
   * Clear prediction cache
   */
  clearCache() {
    this.cache.prediction = null;
    this.cache.timestamp = 0;
    logger.debug('ML prediction cache cleared');
  }
}

// Singleton instance
const mlClient = new MLClient();

module.exports = mlClient;