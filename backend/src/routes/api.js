const express = require('express');
const router = express.Router();
const metricsCollector = require('../services/metricsCollector');
const mlClient = require('../services/mlClient');

// Rate limiter is applied globally in server.js - no need to apply here

// Get current metrics
router.get('/metrics/current', (req, res) => {
  const metrics = metricsCollector.getCurrentMetrics();
  res.json(metrics);
});

// Get historical metrics
router.get('/metrics/history', (req, res) => {
  const seconds = parseInt(req.query.seconds) || 300;
  const metrics = metricsCollector.getHistoricalMetrics(seconds);
  res.json({
    count: metrics.length,
    metrics: metrics,
  });
});

// Trigger ML model retraining
router.post('/ml/retrain', async (req, res) => {
  try {
    const hours = req.body.hours || 24;
    const result = await mlClient.retrain(hours);

    res.json({
      status: 'success',
      message: 'Model retrained successfully',
      result: result,
    });
  } catch (error) {
    res.status(500).json({
      error: 'Retraining failed',
      message: error.message,
    });
  }
});

// Get ML service health
router.get('/ml/health', async (req, res) => {
  const health = await mlClient.checkHealth();
  res.json(health);
});

// Test endpoint for generating load
router.get('/data', (req, res) => {
  res.json({
    data: 'Sample data',
    timestamp: Date.now(),
    worker: process.pid,
  });
});

// Analytics endpoint (low priority for load shedding)
router.get('/analytics', (req, res) => {
  res.json({
    analytics: 'Sample analytics',
    timestamp: Date.now(),
  });
});

// Critical endpoint (high priority)
router.post('/critical', (req, res) => {
  res.json({
    status: 'processed',
    timestamp: Date.now(),
  });
});

module.exports = router;
