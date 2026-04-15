import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000';

const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  timeout: 10000,
});

export const simulateTraffic = async (pattern, duration) => {
  return api.post('/simulate/traffic', { pattern, duration });
};

export const stopSimulation = async () => {
  return api.post('/simulate/stop');
};

export const getSimulationStatus = async () => {
  return api.get('/simulate/status');
};

export const getMetricsCurrent = async () => {
  return api.get('/metrics/current');
};

export const getMetricsHistory = async (seconds = 300) => {
  return api.get(`/metrics/history?seconds=${seconds}`);
};

export const retrainModel = async (hours = 24) => {
  return api.post('/ml/retrain', { hours });
};

export default api;
