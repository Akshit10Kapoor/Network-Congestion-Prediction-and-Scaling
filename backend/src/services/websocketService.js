const { Server } = require('socket.io');
const config = require('../config/config');
const logger = require('../utils/logger');
const metricsCollector = require('./metricsCollector');

class WebSocketService {
  constructor() {
    this.io = null;
    this.connectedClients = new Map();  // Track connected clients

    logger.info('WebSocket Service initialized');
  }

  /**
   * Initialize Socket.IO server
   * @param {Object} httpServer - HTTP server instance
   */
  initialize(httpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    this._setupEventHandlers();

    logger.info('WebSocket server initialized');
  }

  /**
   * Setup Socket.IO event handlers
   * @private
   */
  _setupEventHandlers() {
    this.io.on('connection', (socket) => {
      const clientId = socket.id;

      logger.info(`Client connected: ${clientId}`);

      // Add to connected clients
      this.connectedClients.set(clientId, {
        id: clientId,
        connectedAt: Date.now(),
        socket: socket,
      });

      // Update metrics collector with connection count
      metricsCollector.setActiveConnections(this.connectedClients.size);

      // Send current metrics immediately
      const currentMetrics = metricsCollector.getCurrentMetrics();
      socket.emit('metrics', currentMetrics);

      // Handle client disconnect
      socket.on('disconnect', (reason) => {
        logger.info(`Client disconnected: ${clientId}, reason: ${reason}`);

        this.connectedClients.delete(clientId);
        metricsCollector.setActiveConnections(this.connectedClients.size);
      });

      // Handle ping from client (for keeping connection alive)
      socket.on('ping', () => {
        socket.emit('pong');
      });

      // Handle client errors
      socket.on('error', (error) => {
        logger.error(`Socket error for client ${clientId}: ${error.message}`);
      });
    });

    this.io.on('error', (error) => {
      logger.error(`WebSocket server error: ${error.message}`);
    });
  }

  /**
   * Broadcast event to all connected clients
   * @param {String} event - Event name
   * @param {Object} data - Data to broadcast
   */
  broadcast(event, data) {
    if (!this.io) {
      logger.warn('WebSocket server not initialized');
      return;
    }

    this.io.emit(event, data);
  }

  /**
   * Broadcast event to specific client
   * @param {String} clientId - Socket ID of the client
   * @param {String} event - Event name
   * @param {Object} data - Data to send
   */
  sendToClient(clientId, event, data) {
    const client = this.connectedClients.get(clientId);

    if (client) {
      client.socket.emit(event, data);
    } else {
      logger.warn(`Client not found: ${clientId}`);
    }
  }

  /**
   * Get number of connected clients
   * @returns {Number} Number of connected clients
   */
  getConnectionCount() {
    return this.connectedClients.size;
  }

  /**
   * Get all connected client IDs
   * @returns {Array} Array of client IDs
   */
  getConnectedClients() {
    return Array.from(this.connectedClients.keys());
  }

  /**
   * Close all connections and shutdown server
   */
  shutdown() {
    if (this.io) {
      logger.info('Shutting down WebSocket server...');

      this.io.close(() => {
        logger.info('WebSocket server closed');
      });

      this.connectedClients.clear();
    }
  }
}

// Singleton instance
const websocketService = new WebSocketService();

module.exports = websocketService;
