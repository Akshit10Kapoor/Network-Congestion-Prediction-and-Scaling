# 🌐 Network Congestion Prediction System

An ML-based system that predicts network congestion in advance and dynamically adjusts the backend to prevent crashes during traffic spikes.

## 📋 Overview

This project demonstrates real-world network engineering concepts:
- **Predictive Scaling**: Prophet time-series ML model predicts congestion 60 seconds ahead
- **Dynamic Backend Adjustments**: 4 mitigation mechanisms automatically activate based on predictions
- **Real-time Monitoring**: WebSocket-powered dashboard with live metrics and visualizations
- **Traffic Simulation**: Built-in traffic generators for testing (normal, spike, burst, gradual increase)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│              FRONTEND (React + Socket.IO)                    │
│  • Real-time metrics dashboard                              │
│  • Traffic pattern simulator                                │
│  • ML prediction visualization                              │
│  • Backend adjustment logs                                  │
└───────────────────────────┬─────────────────────────────────┘
                            │ WebSocket + HTTP
┌───────────────────────────┴─────────────────────────────────┐
│         NODE.JS BACKEND (Express + Cluster)                  │
│  • Congestion Controller (orchestrator)                     │
│  • 4 Adjustment Mechanisms:                                 │
│    - Adaptive rate limiting                                 │
│    - Dynamic worker scaling (2-8 workers)                   │
│    - Request queuing (Redis/Bull)                           │
│    - Priority-based load shedding                           │
│  • Metrics collection (CPU, memory, RPS, latency)           │
│  • WebSocket broadcast service                              │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTP API
┌───────────────────────────┴─────────────────────────────────┐
│           ML SERVICE (Python + Flask)                        │
│  • Prophet time-series model                                │
│  • Synthetic data generator                                 │
│  • Training pipeline                                        │
│  • Prediction API (60s ahead forecast)                      │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Docker & Docker Compose (recommended)
- OR: Node.js 18+, Python 3.9+, Redis

### Option 1: Docker (Recommended)

```bash
# Start all services
docker-compose up

# Wait for services to start (initial model training takes ~2 minutes)
# Check logs:
docker-compose logs ml-service

# Access the dashboard
open http://localhost:3000
```

### Option 2: Manual Setup

**1. Start Redis**
```bash
redis-server
```

**2. Start ML Service**
```bash
cd ml-service
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

**3. Start Backend**
```bash
cd backend
npm install
npm start
```

**4. Start Frontend**
```bash
cd frontend
npm install
npm start
```

## 📊 Using the Dashboard

### 1. Normal Operation

When you first load the dashboard:
- **Metrics Panel**: Shows real-time stats (RPS, CPU, memory, workers, queue)
- **Prediction Chart**: ML predictions update every 10 seconds
- **Logs Panel**: Records all backend adjustments

### 2. Simulate Traffic Patterns

Click any button in the "Traffic Simulator" panel:

**Normal** (50 req/s, 60s)
- Steady baseline traffic
- System remains at 2 workers
- Low congestion

**Gradual Increase** (50→300 req/s, 180s)
- Linear traffic ramp-up
- Watch workers scale from 2 → 4 → 6
- Rate limit adjusts from 1000 → 500 → 200 req/min
- Demonstrates smooth scaling

**Spike** (50→500 req/s, 60s)
- Sudden traffic burst
- **ML prediction warns 30-60s ahead!**
- Workers jump to 8
- Rate limit drops to 50 req/min
- Queue activates
- Load shedding rejects low-priority requests

**Burst** (intermittent 400 req/s, 120s)
- Repeated traffic bursts every 20s
- System oscillates between adjustments
- Queue helps absorb bursts

### 3. Observing ML Predictions

- **Prediction Chart**: Blue line shows predicted congestion
- **Color Coding**:
  - 🟢 Green (0-25%): LOW congestion
  - 🟡 Yellow (25-50%): MEDIUM congestion
  - 🟠 Orange (50-75%): HIGH congestion
  - 🔴 Red (75-100%): CRITICAL congestion

**Key Insight**: The prediction appears **before** the actual spike, giving the system time to scale proactively!

### 4. Backend Adjustment Logs

Each log entry shows:
- **Timestamp**: When the adjustment occurred
- **Congestion Level**: Predicted severity
- **Actions Taken**:
  - Rate Limit: Current requests/min cap
  - Workers: Number of active worker processes
  - Queue Size: Requests waiting in queue

## 🔬 Testing End-to-End

### Test Scenario: Spike Handling

1. **Baseline** (first 30 seconds):
   - Observe normal metrics (~50 RPS, 2 workers)
   - Prediction shows "LOW" congestion

2. **Click "Spike" Button**

3. **Pre-spike** (seconds 30-45):
   - ✅ ML prediction jumps to "CRITICAL" (red)
   - ✅ Workers scale to 8 (proactive!)
   - ✅ Rate limit drops to 50 req/min
   - ✅ System is ready before spike hits

4. **During Spike** (seconds 45-60):
   - RPS jumps to 500
   - Response times increase but system doesn't crash
   - Queue absorbs overflow requests
   - Some low-priority requests shed (503 responses)

5. **Recovery** (seconds 60-90):
   - Traffic returns to normal
   - Workers scale back down to 2
   - Rate limit increases
   - Queue processes pending requests

**Success Criteria**:
- ✅ No 500 errors during spike
- ✅ System predicts congestion 30-60s ahead
- ✅ Workers scale from 2 → 8 → 2
- ✅ Dashboard shows all mechanisms activating

## 🛠️ Configuration

### Backend Configuration (`backend/src/config/config.js`)

```javascript
CLUSTER: {
  MIN_WORKERS: 2,
  MAX_WORKERS: 8,
  SCALING_COOLDOWN: 30000  // 30 seconds
}

RATE_LIMIT: {
  LOW: 1000,      // req/min
  MEDIUM: 500,
  HIGH: 200,
  CRITICAL: 50
}

QUEUE: {
  MAX_SIZE: 1000,
  ACTIVATION_THRESHOLD: 0.6,  // Activate at 60% congestion
  DEACTIVATION_THRESHOLD: 0.5
}

LOAD_SHEDDING: {
  THRESHOLD: 0.8,  // Shed at 80% congestion
}
```

### ML Configuration

The Prophet model is trained on 24 hours of synthetic data with 5 traffic patterns:
- Normal (50 RPS baseline)
- Gradual increase (50→300 RPS)
- Spike (50→500 RPS)
- Burst (intermittent 400 RPS)
- Oscillating (sine wave pattern)

**Prediction Horizon**: 60 seconds ahead

## 📁 Project Structure

```
/Users/akshitkapoor/Documents/CN Project/
├── ml-service/
│   ├── model/
│   │   ├── prophet_model.py     # Prophet predictor
│   │   └── model_trainer.py     # Training pipeline
│   ├── data/
│   │   ├── data_generator.py    # Synthetic data generation
│   │   └── preprocessor.py      # Feature engineering
│   ├── app.py                   # Flask API
│   └── Dockerfile
│
├── backend/
│   ├── src/
│   │   ├── master.js            # Cluster master process
│   │   ├── worker.js            # Worker process
│   │   ├── server.js            # Express app
│   │   ├── controllers/
│   │   │   └── congestionController.js  # Main orchestrator
│   │   ├── middleware/
│   │   │   ├── rateLimiter.js   # Adaptive rate limiting
│   │   │   ├── loadShedder.js   # Load shedding
│   │   │   └── requestQueue.js  # Bull/Redis queue
│   │   ├── services/
│   │   │   ├── metricsCollector.js  # Metrics collection
│   │   │   ├── mlClient.js          # ML service client
│   │   │   ├── workerScaler.js      # Dynamic scaling
│   │   │   └── websocketService.js  # WebSocket broadcast
│   │   └── routes/
│   │       ├── api.js           # API endpoints
│   │       └── simulation.js    # Traffic simulation
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Main dashboard
│   │   ├── App.css              # Styling
│   │   └── services/
│   │       ├── websocket.js     # Socket.IO client
│   │       └── api.js           # HTTP API client
│   └── Dockerfile
│
└── docker-compose.yml
```

## 🔌 API Endpoints

### ML Service (Port 5000)

- `POST /predict` - Get congestion prediction
- `POST /train` - Retrain model
- `GET /health` - Health check

### Backend (Port 4000)

- `GET /api/metrics/current` - Current metrics
- `GET /api/metrics/history?seconds=300` - Historical metrics
- `POST /api/simulate/traffic` - Start traffic simulation
- `POST /api/ml/retrain` - Trigger model retraining
- `GET /health` - Health check

## 🐛 Troubleshooting

### ML Service Won't Start

```bash
# Check logs
docker-compose logs ml-service

# Common issue: Model training timeout
# Solution: Increase start_period in docker-compose.yml
```

### Backend Can't Connect to ML Service

```bash
# Verify ML service is healthy
curl http://localhost:5000/health

# Should return: {"status": "healthy", "model_loaded": true}
```

### Frontend Not Connecting

```bash
# Check backend WebSocket
# In browser console, you should see: "WebSocket connected"

# Verify CORS settings in backend/src/config/config.js
```

### Redis Connection Failed

```bash
# Verify Redis is running
redis-cli ping
# Should return: PONG

# Or with Docker:
docker-compose ps redis
```

## 🎓 Educational Value

This project demonstrates:

1. **Machine Learning in Production**
   - Time-series forecasting with Prophet
   - Real-time inference in a live system
   - Model training and retraining pipeline

2. **Distributed Systems**
   - Node.js clustering and worker processes
   - Message queuing with Redis/Bull
   - WebSocket real-time communication

3. **Network Engineering**
   - Congestion control mechanisms
   - Load balancing and shedding
   - Rate limiting strategies

4. **Full-Stack Development**
   - React frontend with real-time updates
   - Express.js backend with middleware
   - Flask ML service
   - Docker containerization

## 📜 License

MIT

## 🙏 Acknowledgments

- [Facebook Prophet](https://facebook.github.io/prophet/) - Time-series forecasting
- [Bull](https://github.com/OptimalBits/bull) - Redis-based queue
- [Socket.IO](https://socket.io/) - Real-time WebSocket library
- [Recharts](https://recharts.org/) - React charting library

---

**Built as a Computer Networks course project** 🚀
