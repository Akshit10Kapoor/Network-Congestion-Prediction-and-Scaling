const express = require('express');
const router = express.Router();
const config = require('../config/config');
const logger = require('../utils/logger');

/**
 * Start traffic simulation
 */
router.post('/traffic', async (req, res) => {
  const { pattern, duration } = req.body;

  if (!pattern || !duration) {
    return res.status(400).json({
      error: 'Missing required fields: pattern, duration',
    });
  }

  const patterns = Object.keys(config.SIMULATION.PATTERNS).map(k => k.toLowerCase());

  if (!patterns.includes(pattern.toLowerCase())) {
    return res.status(400).json({
      error: `Invalid pattern. Must be one of: ${patterns.join(', ')}`,
    });
  }

  logger.info(`Sending simulation start command to master: ${pattern} for ${duration}s`);

  // Forward to master
  if (process.send) {
    process.send({
      type: 'simulation-start',
      data: { pattern, duration }
    });
  }

  // Update local activeSimulation optimistically
  global.activeSimulation = {
    pattern: pattern,
    duration: duration,
    startTime: Date.now()
  };

  res.json({
    status: 'started',
    pattern: pattern,
    duration: duration,
  });
});

/**
 * Get simulation status
 */
router.get('/status', (req, res) => {
  if (!global.activeSimulation) {
    return res.json({ active: false });
  }

  const elapsed = (Date.now() - global.activeSimulation.startTime) / 1000;
  const remaining = Math.max(0, global.activeSimulation.duration - elapsed);

  if (remaining <= 0) {
    return res.json({ active: false });
  }

  res.json({
    active: true,
    pattern: global.activeSimulation.pattern,
    duration: global.activeSimulation.duration,
    elapsed: Math.floor(elapsed),
    remaining: Math.floor(remaining),
  });
});

/**
 * Stop active simulation
 */
router.post('/stop', (req, res) => {
  logger.info('Sending simulation stop command to master');
  
  if (process.send) {
    process.send({ type: 'simulation-stop' });
  }
  
  global.activeSimulation = null;

  res.json({ status: 'stopped' });
});

module.exports = router;
