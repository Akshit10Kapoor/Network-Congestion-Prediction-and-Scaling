import React, { useState, useEffect, useMemo } from 'react';
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { connectWebSocket } from './services/websocket';
import { simulateTraffic, stopSimulation } from './services/api';
import { LearnModal, DevelopedByModal, HelpModal, DownloadModal } from './Modals';
import './App.css';

function App() {
  const [metrics, setMetrics] = useState(null);
  const [metricsHistory, setMetricsHistory] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [simulating, setSimulating] = useState(null);

  // Modal state
  const [activeModal, setActiveModal] = useState(null); // 'learn' | 'developedby' | 'help' | 'download'

  // Close modal on Escape key
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') setActiveModal(null); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Initialize WebSocket
  useEffect(() => {
    const ws = connectWebSocket();
    setSocket(ws);

    ws.on('connect', () => setConnected(true));
    ws.on('disconnect', () => setConnected(false));

    ws.on('metrics', (data) => {
      setMetrics(data);
      setMetricsHistory(prev => [...prev.slice(-119), {
        timestamp: data.timestamp,
        rps: data.requests_per_second,
        responseTime: data.avg_response_time,
        workers: data.active_workers,
        cpu: data.cpu_usage,
      }]);
    });

    ws.on('prediction', (data) => {
      setPredictions(prev => [...prev.slice(-59), {
        ...data,
        timestamp: data.timestamp || Date.now(),
      }]);
    });

    ws.on('backend-adjustment', (data) => {
      setLogs(prev => [data, ...prev.slice(0, 49)]);
    });

    return () => ws.close();
  }, []);

  const handleSimulate = async (pattern) => {
    try {
      setSimulating(pattern);
      await simulateTraffic(pattern, getPatternDuration(pattern));
      const duration = getPatternDuration(pattern);
      setTimeout(() => setSimulating(null), duration * 1000);
    } catch (error) {
      setSimulating(null);
      console.error('Simulation error:', error);
    }
  };

  const handleStop = async () => {
    try {
      await stopSimulation();
      setSimulating(null);
    } catch (error) {
      console.error('Stop error:', error);
      setSimulating(null);
    }
  };

  const getPatternDuration = (pattern) => {
    const durations = { normal: 60, gradual_increase: 180, spike: 60, burst: 120 };
    return durations[pattern] || 60;
  };

  const getCongestionColor = (level) => {
    if (!level) return '#2e9e62';
    if (level < 0.25) return '#2e9e62';
    if (level < 0.5) return '#d98a18';
    if (level < 0.75) return '#c44a28';
    return '#a0180a';
  };

  const getCategoryStyle = (category) => {
    const colors = {
      low: '#2e9e62',
      medium: '#d98a18',
      high: '#c44a28',
      critical: '#a0180a',
    };
    return { backgroundColor: colors[category] || colors.low };
  };

  // Helper: normalize any timestamp to ms
  const toMs = (ts) => {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
    return new Date(ts).getTime();
  };

  // Merge metricsHistory with predictions — carry-forward within 10s window
  const combinedChartData = useMemo(() => {
    let lastPrediction = null;
    return metricsHistory.map((m) => {
      const mTs = toMs(m.timestamp);
      const match = predictions.find(p => Math.abs(toMs(p.timestamp) - mTs) < 10000);
      if (match) lastPrediction = match;
      return {
        ...m,
        congestion_level: lastPrediction?.congestion_level ?? null,
        confidence: lastPrediction?.confidence ?? null,
      };
    });
  }, [metricsHistory, predictions]);

  const latestPrediction = predictions[predictions.length - 1];

  return (
    <div className="app">
      <header className="header">
        <h1>🌐 Network Congestion Prediction System</h1>

        <div className="header-right">
          {/* Nav Buttons */}
          <nav className="nav-buttons">
            <button className="nav-btn" onClick={() => setActiveModal('learn')}>Learn</button>
            <button className="nav-btn" onClick={() => setActiveModal('developedby')}>Developed by</button>
            <button className="nav-btn" onClick={() => setActiveModal('help')}>Help</button>
            <button className="nav-btn nav-btn--download" onClick={() => setActiveModal('download')}>Download</button>
          </nav>

          {/* Connection Status */}
          <div className="connection-status">
            <span className={`status-dot ${connected ? 'connected' : 'disconnected'}`}></span>
            {connected ? 'Connected' : 'Disconnected'}
          </div>
        </div>
      </header>

      {/* Modals */}
      {activeModal === 'learn'       && <LearnModal       onClose={() => setActiveModal(null)} />}
      {activeModal === 'developedby' && <DevelopedByModal onClose={() => setActiveModal(null)} />}
      {activeModal === 'help'        && <HelpModal        onClose={() => setActiveModal(null)} />}
      {activeModal === 'download'    && <DownloadModal    onClose={() => setActiveModal(null)} />}

      <div className="dashboard">
        {/* Metrics Panel */}
        <div className="panel metrics-panel">
          <h2>📊 Real-time Metrics</h2>
          {metrics ? (
            <div className="metrics-cards">
              <MetricCard
                title="Requests/sec"
                value={metrics.requests_per_second}
                color={getCongestionColor(metrics.requests_per_second / 500)}
              />
              <MetricCard
                title="Response Time"
                value={`${metrics.avg_response_time}ms`}
                color={metrics.avg_response_time > 500 ? '#a0180a' : metrics.avg_response_time > 200 ? '#d98a18' : '#2e9e62'}
              />
              <MetricCard
                title="CPU Usage"
                value={`${metrics.cpu_usage.toFixed(1)}%`}
                color={metrics.cpu_usage > 80 ? '#a0180a' : '#d97c1a'}
              />
              <MetricCard title="Memory" value={`${metrics.memory_usage.toFixed(1)}%`} />
              <MetricCard title="Workers" value={metrics.active_workers} color="#8a50b8" />
              <MetricCard title="Queue" value={metrics.queue_length} />
            </div>
          ) : (
            <p className="loading-text">⏳ Waiting for metrics...</p>
          )}
        </div>

        {/* Traffic Simulator */}
        <div className="panel simulator-panel">
          <h2>🚦 Traffic Simulator</h2>
          <p>Simulate different traffic patterns to test congestion prediction:</p>
          <div className="simulator-buttons">
            <button
              onClick={() => handleSimulate('normal')}
              className={`sim-btn normal ${simulating === 'normal' ? 'active' : ''}`}
              disabled={!!simulating}
            >
              Normal<span>50 req/s, 60s</span>
            </button>
            <button
              onClick={() => handleSimulate('gradual_increase')}
              className={`sim-btn gradual ${simulating === 'gradual_increase' ? 'active' : ''}`}
              disabled={!!simulating}
            >
              Gradual Increase<span>50→300 req/s, 180s</span>
            </button>
            <button
              onClick={() => handleSimulate('spike')}
              className={`sim-btn spike ${simulating === 'spike' ? 'active' : ''}`}
              disabled={!!simulating}
            >
              Spike<span>50→500 req/s, 60s</span>
            </button>
            <button
              onClick={() => handleSimulate('burst')}
              className={`sim-btn burst ${simulating === 'burst' ? 'active' : ''}`}
              disabled={!!simulating}
            >
              Burst<span>Intermittent 400 req/s, 120s</span>
            </button>
          </div>
          {simulating && (
            <div className="sim-status">
              <span className="sim-running">⚡ Running: {simulating.replace('_', ' ')}</span>
              <button onClick={handleStop} className="stop-btn">⏹ Stop</button>
            </div>
          )}
        </div>

        {/* Combined Chart */}
        <div className="panel chart-panel">
          <h2>⚡🧠 Live Traffic & ML Congestion Predictions</h2>
          <p className="chart-description">
            Real-time traffic metrics overlaid with ML congestion predictions — see how the system proactively scales workers before congestion hits.
          </p>

          {latestPrediction && (
            <div className="prediction-summary">
              <div className="congestion-indicator" style={getCategoryStyle(latestPrediction?.congestion_category)}>
                {(latestPrediction?.congestion_category || 'LOW').toUpperCase()}
              </div>
              <div className="prediction-details">
                <span>Level: {((latestPrediction?.congestion_level || 0) * 100).toFixed(0)}%</span>
                <span>Predicted RPS: {(latestPrediction?.predicted_rps || 0).toFixed(0)}</span>
                <span>Confidence: {((latestPrediction?.confidence || 0) * 100).toFixed(0)}%</span>
              </div>
            </div>
          )}

          {combinedChartData.length > 2 ? (
            <ResponsiveContainer width="100%" height={380}>
              <AreaChart data={combinedChartData}>
                <defs>
                  <linearGradient id="responseTimeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c44a28" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#c44a28" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="rpsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97c1a" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#d97c1a" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="congestionGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8a50b8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8a50b8" stopOpacity={0.03} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#f5d9b0" />

                <XAxis
                  dataKey="timestamp"
                  tickFormatter={(ts) => new Date(toMs(ts)).toLocaleTimeString()}
                  stroke="#b08050"
                  tick={{ fontSize: 11, fill: '#a06030' }}
                />

                <YAxis
                  yAxisId="left"
                  stroke="#c44a28"
                  tick={{ fill: '#c44a28', fontSize: 11 }}
                  label={{ value: 'Response Time (ms)', angle: -90, position: 'insideLeft', fill: '#c44a28', fontSize: 11 }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#d97c1a"
                  tick={{ fill: '#d97c1a', fontSize: 11 }}
                  label={{ value: 'RPS / Workers', angle: 90, position: 'insideRight', fill: '#d97c1a', fontSize: 11 }}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[0, 1]}
                  tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
                  stroke="#8a50b8"
                  tick={{ fill: '#8a50b8', fontSize: 11 }}
                  width={55}
                  label={{ value: 'Congestion %', angle: 90, position: 'insideRight', fill: '#8a50b8', fontSize: 11, dx: 50 }}
                />

                <Tooltip
                  labelFormatter={(ts) => new Date(toMs(ts)).toLocaleTimeString()}
                  formatter={(value, name) => {
                    if (name === 'Congestion Level' || name === 'Confidence') return `${(value * 100).toFixed(0)}%`;
                    if (name === 'Response Time (ms)') return `${value}ms`;
                    return value;
                  }}
                  contentStyle={{
                    backgroundColor: '#fffaf4',
                    border: '1px solid #f5d9b0',
                    borderRadius: '8px',
                    color: '#3d2e1e',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: '#7c4e28' }} />

                <Area yAxisId="left" type="monotone" dataKey="responseTime" stroke="#2e9e62" fill="url(#responseTimeGradient)" name="Response Time (ms)" strokeWidth={2} dot={false} />
                <Area yAxisId="right" type="monotone" dataKey="rps" stroke="#d97c1a" fill="url(#rpsGradient)" name="Requests/sec" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="workers" stroke="#b07ad4" name="Workers" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                <Area yAxisId="pct" type="monotone" dataKey="congestion_level" stroke="#8a50b8" fill="url(#congestionGradient)" name="Congestion Level" strokeWidth={2} dot={false} connectNulls />
                <Line yAxisId="pct" type="monotone" dataKey="confidence" stroke="#2e9e62" name="Confidence" strokeWidth={1.5} dot={false} strokeDasharray="4 4" connectNulls />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="loading-text">⏳ Collecting data...</p>
          )}
        </div>

        {/* Backend Adjustment Logs */}
        <div className="panel logs-panel">
          <h2>🔧 Backend Adjustment Logs</h2>
          <div className="logs-container">
            {logs.length > 0 ? (
              logs.map((log, idx) => (
                <div key={idx} className="log-entry" style={{ borderLeftColor: getCongestionColor(log.prediction?.congestion_level) }}>
                  <span className="log-time">{new Date(toMs(log.timestamp)).toLocaleTimeString()}</span>
                  <span className="log-category" style={getCategoryStyle(log.prediction?.congestion_category)}>
                    {(log.prediction?.congestion_category || 'low').toUpperCase()}
                  </span>
                  <div className="log-actions">
                    <span>📈 {log.currentMetrics?.requests_per_second || 0} RPS</span>
                    <span>⏱️ {log.currentMetrics?.avg_response_time || 0}ms</span>
                    <span>🚦 {log.actions?.rateLimit?.limit || '—'} req/min</span>
                    <span>👷 {log.actions?.workers || '—'} workers</span>
                    {log.actions?.queue?.active && <span>📋 Queue ON</span>}
                    {log.actions?.loadShedding?.active && <span>🛡️ Shedding ON</span>}
                  </div>
                </div>
              ))
            ) : (
              <p className="loading-text">⏳ No adjustments yet — run a simulation to see actions...</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, color }) {
  return (
    <div className="metric-card" style={color ? { borderLeftColor: color } : {}}>
      <div className="metric-title">{title}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}

export default App;