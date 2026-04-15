require('dotenv').config();

module.exports = {
  // Server configuration
  SERVER: {
    PORT: process.env.PORT || 4000,
    ENV: process.env.NODE_ENV || 'development',
  },

  // Cluster configuration
  CLUSTER: {
    MIN_WORKERS: 2,
    MAX_WORKERS: 8,
    SCALING_COOLDOWN: 10000,  // 10 seconds between scaling operations (was 30s - too slow)
  },

  // Rate limiting thresholds (requests per minute)
  RATE_LIMIT: {
    LOW: 1000,
    MEDIUM: 500,
    HIGH: 200,
    CRITICAL: 50,
  },

  // Request queue configuration
  QUEUE: {
    MAX_SIZE: 1000,
    ACTIVATION_THRESHOLD: 0.6,      // congestion_level to activate queue
    DEACTIVATION_THRESHOLD: 0.5,    // congestion_level to deactivate queue
    REDIS_HOST: process.env.REDIS_HOST || 'localhost',
    REDIS_PORT: process.env.REDIS_PORT || 6379,
  },

  // Load shedding configuration
  LOAD_SHEDDING: {
    THRESHOLD: 0.8,  // congestion_level to start shedding
    PRIORITIES: {
      HIGH: ['POST /api/critical', 'GET /api/health'],
      MEDIUM: ['GET /api/data', 'GET /api/metrics'],
      LOW: ['GET /api/analytics', 'POST /api/logs'],
    },
  },

  // Metrics collection configuration
  METRICS: {
    COLLECTION_INTERVAL: 1000,     // 1 second
    HISTORY_SIZE: 3600,            // Keep 1 hour of data
    PREDICTION_INTERVAL: 5000,     // Request prediction every 5 seconds (was 10s - too slow)
  },

  // ML service configuration
  ML: {
    SERVICE_URL: process.env.ML_SERVICE_URL || 'http://localhost:5000',
    PREDICTION_HORIZON: 60,          // Predict 60 seconds ahead
    MAX_CAPACITY_RPS: 500,           // Maximum requests per second capacity
    CACHE_TTL: 2000,                 // Cache predictions for 2 seconds (was 5s - stale)
  },

  // Traffic simulation patterns
  SIMULATION: {
    PATTERNS: {
      NORMAL: {
        BASE_RATE: 50,
        VARIATION: 10,
        DURATION: 60,
      },
      GRADUAL_INCREASE: {
        START_RATE: 50,
        END_RATE: 300,
        DURATION: 180,
      },
      SPIKE: {
        BASE_RATE: 50,
        SPIKE_RATE: 500,
        SPIKE_DURATION: 30,
        TOTAL_DURATION: 60,
      },
      BURST: {
        BASE_RATE: 50,
        BURST_RATE: 400,
        BURST_DURATION: 10,
        BURST_INTERVAL: 20,  // Burst every 20 seconds
        TOTAL_DURATION: 120,
      },
    },
  },

  // WebSocket configuration
  WEBSOCKET: {
    CORS_ORIGIN: process.env.WEBSOCKET_CORS_ORIGIN || 'http://localhost:3000',
  },

  // Logging configuration
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
};
