import React from 'react';
import './Modals.css';


/* ─────────────────────────────────────────
   LEARN MODAL
───────────────────────────────────────── */
export function LearnModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>

        <h2 className="modal-title">Learn — Network Congestion Prediction</h2>

        <p className="modal-intro">
          <strong>Network Congestion</strong> occurs when a network node or link carries more data
          than it can handle, leading to packet loss, increased latency, and degraded quality of
          service. Proactively predicting congestion before it happens allows systems to scale
          resources, apply rate limits, and reroute traffic — keeping response times low.
        </p>

        <h3 className="modal-section-title">Core Concepts</h3>
        <div className="modal-concept-grid">
          <div className="modal-concept-card">
            <span className="concept-icon">📈</span>
            <strong>Traffic Patterns</strong>
            <p>Real network traffic exhibits patterns — normal baseline, gradual ramp-ups, sudden spikes, and bursty intermittent loads. Each pattern stresses the network differently.</p>
          </div>
          <div className="modal-concept-card">
            <span className="concept-icon">🧠</span>
            <strong>ML Prediction</strong>
            <p>A machine learning model trained on historical RPS, response times, CPU & memory usage predicts the congestion level (0–100%) and category (low / medium / high / critical) for the next 60 seconds.</p>
          </div>
          <div className="modal-concept-card">
            <span className="concept-icon">⚙️</span>
            <strong>Adaptive Backend</strong>
            <p>Based on the prediction, the system automatically adjusts: spinning up/down worker processes, tightening rate limits, activating request queues, and shedding low-priority load.</p>
          </div>
          <div className="modal-concept-card">
            <span className="concept-icon">📊</span>
            <strong>Real-time Metrics</strong>
            <p>Every second, the system collects requests/sec, average response time, CPU usage, memory usage, active workers, and queue depth — feeding both the dashboard and the ML model.</p>
          </div>
        </div>

        <h3 className="modal-section-title">How the Prediction Pipeline Works</h3>
        <ol className="modal-steps">
          <li><strong>Collect</strong> — Metrics are gathered every second from all worker processes.</li>
          <li><strong>Aggregate</strong> — The master process builds a 60-second rolling history window.</li>
          <li><strong>Predict</strong> — The ML service receives the history and returns a congestion level, category, predicted RPS, and confidence score.</li>
          <li><strong>Act</strong> — The congestion controller applies rate limiting, queuing, load shedding, and worker scaling proportional to predicted severity.</li>
          <li><strong>Broadcast</strong> — Both raw metrics and predictions are pushed to the frontend over WebSocket in real-time.</li>
        </ol>

        <h3 className="modal-section-title">Congestion Levels</h3>
        <div className="modal-levels">
          <span className="level-badge low">LOW &lt;25%</span>
          <span className="level-badge medium">MEDIUM 25–50%</span>
          <span className="level-badge high">HIGH 50–75%</span>
          <span className="level-badge critical">CRITICAL &gt;75%</span>
        </div>

        <h3 className="modal-section-title">Video — Network Congestion Explained</h3>
        <div className="modal-video-wrapper">
          {/* ✏️ Replace YOUR_VIDEO_ID with your actual YouTube video ID */}
          <iframe
            src="https://www.youtube.com/embed/CeaN0o4yRA8?rel=0&modestbranding=1"
            title="Network Congestion Explained"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <p className="modal-video-caption">Video: Overview of network congestion and adaptive control mechanisms.</p>

        <h3 className="modal-section-title">References</h3>
        <ul className="modal-references">
          <li>Tanenbaum & Wetherall — <em>Computer Networks</em>, 5th Ed., Chapter 5: The Network Layer.</li>
          <li>Kurose & Ross — <em>Computer Networking: A Top-Down Approach</em>, Chapter 3: Transport Layer.</li>
          <li>RFC 2309 — Recommendations on Queue Management and Congestion Avoidance in the Internet.</li>
          <li>scikit-learn Documentation — <a href="https://scikit-learn.org/stable/" target="_blank" rel="noreferrer">scikit-learn.org</a></li>
        </ul>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   DEVELOPED BY MODAL
───────────────────────────────────────── */
export function DevelopedByModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box modal-box--people" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>

        <h2 className="modal-title">Developed by</h2>
        <div className="people-grid">
          {/* ✏️ Replace src with your actual image paths inside /public/images/ */}
          <div className="person-card">
            <div className="person-avatar">
              <img
                src="Akshit.png"
                alt="Developer 1"
                onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
              />
              <div className="avatar-fallback" style={{ display: 'none' }}>👤</div>
            </div>
            <strong className="person-name">Akshit Kapoor</strong>
            <span className="person-id">24BAI1231</span>
          </div>

          <div className="person-card">
            <div className="person-avatar">
              <img
                src="Navya.png"
                alt="Developer 2"
                onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
              />
              <div className="avatar-fallback" style={{ display: 'none' }}>👤</div>
            </div>
            <strong className="person-name">Navya Gupta</strong>
            <span className="person-id">24BAI1163</span>
          </div>
        </div>

        <div className="divider" />

        <h2 className="modal-title">Guided by</h2>
        <div className="people-grid people-grid--single">
          <div className="person-card person-card--guide">
            <div className="person-avatar person-avatar--guide">
              <img
                src="SwamiSir.png"
                alt="Guide"
                onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
              />
              <div className="avatar-fallback" style={{ display: 'none' }}>👤</div>
            </div>
            <strong className="person-name">Dr. Swaminathan A</strong>
            <span className="person-id">Faculty, Computer Networks</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   HELP MODAL
───────────────────────────────────────── */
export function HelpModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>

        <h2 className="modal-title">Help — How to Use This Dashboard</h2>

        <p className="modal-intro">
          This dashboard monitors live network traffic, predicts congestion using a machine learning
          model, and automatically adjusts backend resources. Here's a guide to every feature.
        </p>

        <h3 className="modal-section-title">🖥️ Real-time Metrics Panel</h3>
        <p className="modal-intro">The top-left panel shows six live metrics updated every second:</p>
        <ul className="modal-list">
          <li><strong>Requests/sec (RPS)</strong> — Current incoming request rate. Color-coded green → yellow → red as load increases.</li>
          <li><strong>Response Time</strong> — Average time in milliseconds to handle a request. Turns red above 500ms.</li>
          <li><strong>CPU Usage</strong> — Server CPU utilisation percentage. Red above 80%.</li>
          <li><strong>Memory</strong> — RAM usage percentage across the system.</li>
          <li><strong>Workers</strong> — Number of active Node.js worker processes. Scales up/down automatically based on predictions.</li>
          <li><strong>Queue</strong> — Number of requests currently waiting in the queue during congestion.</li>
        </ul>

        <h3 className="modal-section-title">🚦 Traffic Simulator</h3>
        <p className="modal-intro">Inject synthetic traffic to see the system respond in real-time:</p>
        <ul className="modal-list">
          <li><strong>Normal</strong> — Steady 50 req/s for 60 seconds. Use this to see baseline behaviour.</li>
          <li><strong>Gradual Increase</strong> — Ramps from 50 to 300 req/s over 180 seconds. Best demo of proactive scaling.</li>
          <li><strong>Spike</strong> — Sudden jump to 500 req/s for 60 seconds. Tests emergency rate limiting and load shedding.</li>
          <li><strong>Burst</strong> — Intermittent bursts up to 400 req/s over 120 seconds. Tests burst handling logic.</li>
        </ul>
        <p className="modal-intro">Only one simulation runs at a time. Press <strong>Stop</strong> to end it early.</p>

        <h3 className="modal-section-title">📊 Live Traffic & ML Prediction Chart</h3>
        <p className="modal-intro">The main chart shows five overlaid data series on a shared time axis:</p>
        <ul className="modal-list">
          <li><strong>Response Time (ms)</strong> — Orange area, left Y-axis. Tracks request latency.</li>
          <li><strong>Requests/sec</strong> — Blue area, right Y-axis. Raw traffic volume.</li>
          <li><strong>Workers</strong> — Purple dashed line, right Y-axis. Watch it scale up ahead of congestion.</li>
          <li><strong>Congestion Level</strong> — Violet filled area, far-right % axis. The ML model's prediction (0–100%).</li>
          <li><strong>Confidence</strong> — Cyan dashed line, far-right % axis. How certain the ML model is about its prediction.</li>
        </ul>

        <h3 className="modal-section-title">🔧 Backend Adjustment Logs</h3>
        <p className="modal-intro">
          Every time the ML model fires a prediction cycle, the system logs the actions taken.
          Each entry shows: timestamp, congestion category badge, current RPS, response time,
          the rate limit applied (req/min), active worker count, and whether request queuing
          or load shedding is currently active.
        </p>

        <h3 className="modal-section-title">💡 Tips for Best Results</h3>
        <ul className="modal-list">
          <li>Run <strong>Gradual Increase</strong> first — it's the clearest demonstration of the prediction system working proactively.</li>
          <li>Watch the <strong>Workers</strong> line rise <em>before</em> Response Time spikes — that's the ML prediction kicking in early.</li>
          <li>The <strong>Congestion Level</strong> area going orange or red means the model is predicting heavy load in the next 60 seconds.</li>
          <li>Low <strong>Confidence</strong> (below 50%) means the model is uncertain — usually during unusual traffic patterns.</li>
          <li>If predictions show 0% flat for a long time, the ML service may be restarting. Check the Docker logs.</li>
        </ul>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   DOWNLOAD MODAL
───────────────────────────────────────── */
export function DownloadModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box modal-box--small" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>✕</button>
        <h2 className="modal-title">Download</h2>
        <p className="modal-intro" style={{ textAlign: 'center', padding: '2rem 0' }}>
          🚧 Download feature coming soon.
        </p>
      </div>
    </div>
  );
}