const os = require('os');
const config = require('../config/config');
const logger = require('../utils/logger');

class MetricsCollector {
  constructor() {
    this.metrics = [];  // Circular buffer of metrics
    this.maxHistory = config.METRICS.HISTORY_SIZE;
    this.collectionInterval = config.METRICS.COLLECTION_INTERVAL;
    this.intervalId = null;

    // Request tracking
    this.requestTimestamps = [];  // For calculating RPS
    this.responseTimes = [];      // For calculating avg response time
    this.errorCount = 0;
    this.totalRequests = 0;

    // WebSocket connections
    this.activeConnections = 0;

    // Initial CPU measurement
    this.previousCPUUsage = this._getCPUUsage();

    // Simulated metrics (set by simulation, overrides real values when active)
    this.simulatedRPS = 0;
    this.simulatedResponseTime = 0;
    this.simulationActive = false;

    logger.info('Metrics Collector initialized');
  }

  /**
   * Inject simulated metrics directly (called from simulation via IPC)
   * @param {Number} rps - Simulated requests per second
   * @param {Number} responseTime - Simulated response time in ms
   */
  injectSimulatedMetrics(rps, responseTime) {
    this.simulatedRPS = rps;
    this.simulatedResponseTime = responseTime;
    this.simulationActive = rps > 0;
  }

  /**
   * Clear simulated metrics (called when simulation ends)
   */
  clearSimulatedMetrics() {
    this.simulatedRPS = 0;
    this.simulatedResponseTime = 0;
    this.simulationActive = false;
  }

  /**
   * Start collecting metrics at regular intervals
   */
  start() {
    if (this.intervalId) {
      logger.warn('Metrics collection already started');
      return;
    }

    logger.info(`Starting metrics collection (interval: ${this.collectionInterval}ms)`);

    this.intervalId = setInterval(() => {
      const metric = this._collectMetric();
      this._addMetric(metric);
    }, this.collectionInterval);
  }

  /**
   * Stop collecting metrics
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('Metrics collection stopped');
    }
  }

  /**
   * Track an incoming request
   */
  trackRequest() {
    const now = Date.now();
    this.requestTimestamps.push(now);
    this.totalRequests++;

    // Clean old timestamps (older than 1 second)
    this.requestTimestamps = this.requestTimestamps.filter(ts => now - ts < 1000);
  }

  /**
   * Track request response time
   * @param {Number} duration - Response time in milliseconds
   * @param {Boolean} isError - Whether the request resulted in an error
   */
  trackResponse(duration, isError = false) {
    this.responseTimes.push(duration);

    if (isError) {
      this.errorCount++;
    }

    // Keep only last 100 response times
    if (this.responseTimes.length > 100) {
      this.responseTimes.shift();
    }
  }

  /**
   * Get current metrics snapshot
   * @returns {Object} Current metrics
   */
  getCurrentMetrics() {
    return this._collectMetric();
  }

  /**
   * Get historical metrics
   * @param {Number} seconds - Number of seconds of history to retrieve
   * @returns {Array} Array of metric objects
   */
  getHistoricalMetrics(seconds) {
    const count = Math.min(seconds, this.metrics.length);
    return this.metrics.slice(-count);
  }

  /**
   * Get all metrics
   * @returns {Array} All stored metrics
   */
  getAllMetrics() {
    return this.metrics;
  }

  /**
   * Set active WebSocket connections count
   * @param {Number} count - Number of active connections
   */
  setActiveConnections(count) {
    this.activeConnections = count;
  }

  /**
   * Collect current metric snapshot
   * @private
   * @returns {Object} Metric object
   */
  _collectMetric() {
    const now = Date.now();

    // Calculate real requests per second
    const recentRequests = this.requestTimestamps.filter(ts => now - ts < 1000);
    let requestsPerSecond = recentRequests.length;

    // Use simulated RPS if active (overrides real count)
    if (this.simulationActive && this.simulatedRPS > 0) {
      requestsPerSecond = this.simulatedRPS;
    }

    // Calculate average response time
    let avgResponseTime = this.responseTimes.length > 0
      ? this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length
      : 0;

    // Use simulated response time if active
    if (this.simulationActive && this.simulatedResponseTime > 0) {
      avgResponseTime = this.simulatedResponseTime;
    }

    // Calculate error rate
    const errorRate = this.totalRequests > 0
      ? this.errorCount / this.totalRequests
      : 0;

    // Get CPU and memory usage
    const cpuUsage = this._calculateCPUUsage();
    const memoryUsage = this._getMemoryUsage();

    // Get worker count (will be set by master process)
    const activeWorkers = this._getWorkerCount();

    // Get queue length (will be set by queue middleware)
    const queueLength = this._getQueueLength();

    // Calculate derived metrics
    const requestsDelta = this._calculateRequestsDelta(requestsPerSecond);
    const trend = this._calculateTrend();

    const metric = {
      timestamp: now,
      requests_per_second: requestsPerSecond,
      avg_response_time: Math.round(avgResponseTime),
      active_connections: this.activeConnections,
      cpu_usage: cpuUsage,
      memory_usage: memoryUsage,
      queue_length: queueLength,
      error_rate: errorRate,
      active_workers: activeWorkers,
      requests_delta: requestsDelta,
      trend: trend,
    };

    return metric;
  }

  /**
   * Add metric to history (circular buffer)
   * @private
   */
  _addMetric(metric) {
    this.metrics.push(metric);

    // Trim old metrics
    if (this.metrics.length > this.maxHistory) {
      this.metrics.shift();
    }
  }

  /**
   * Calculate CPU usage percentage
   * @private
   */
  _calculateCPUUsage() {
    const currentUsage = this._getCPUUsage();
    let cpuPercent = 0;

    if (this.previousCPUUsage) {
      const deltaTotal = currentUsage.total - this.previousCPUUsage.total;
      const deltaIdle = currentUsage.idle - this.previousCPUUsage.idle;
      // CPU usage = fraction of time NOT spent idle
      cpuPercent = deltaTotal > 0 ? ((deltaTotal - deltaIdle) / deltaTotal) * 100 : 0;
    }

    this.previousCPUUsage = currentUsage;

    return Math.min(100, Math.max(0, cpuPercent));  // Clamp to [0, 100]
  }

  /**
   * Get CPU usage totals
   * @private
   */
  _getCPUUsage() {
    const cpus = os.cpus();
    let total = 0;
    let idle = 0;

    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        total += cpu.times[type];
      }
      idle += cpu.times.idle;
    });

    return { total, idle };
  }

  /**
   * Get memory usage percentage
   * @private
   */
  _getMemoryUsage() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    return (usedMem / totalMem) * 100;
  }

  /**
   * Get active worker count (set by master process)
   * @private
   */
  _getWorkerCount() {
    // This will be set by the master process
    return global.workerCount || 0;
  }

  /**
   * Get queue length (set by queue middleware)
   * @private
   */
  _getQueueLength() {
    // This will be set by the queue middleware
    return global.queueLength || 0;
  }

  /**
   * Calculate change in requests per second
   * @private
   */
  _calculateRequestsDelta(currentRPS) {
    if (this.metrics.length === 0) return 0;

    const previousMetric = this.metrics[this.metrics.length - 1];
    return currentRPS - (previousMetric.requests_per_second || 0);
  }

  /**
   * Calculate trend using moving average
   * @private
   */
  _calculateTrend() {
    if (this.metrics.length < 30) return 0;

    const recent30 = this.metrics.slice(-30);
    const avgRecent = recent30.reduce((sum, m) => sum + m.requests_per_second, 0) / 30;

    const current = this.metrics[this.metrics.length - 1]?.requests_per_second || 0;

    return current - avgRecent;
  }

  /**
   * Reset error count (called periodically to avoid overflow)
   */
  resetErrorCount() {
    this.errorCount = 0;
    this.totalRequests = 0;
  }
}

// Singleton instance
const metricsCollector = new MetricsCollector();

module.exports = metricsCollector;
