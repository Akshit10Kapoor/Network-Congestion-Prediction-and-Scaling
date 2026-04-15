import pickle
import os
import pandas as pd
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class SimplePredictor:
    """
    Simple time-series predictor using linear regression
    Much more reliable than Prophet for demo purposes
    """

    def __init__(self, model_path='trained_models/simple_model.pkl'):
        self.model_path = model_path
        self.model = LinearRegression()
        self.scaler = StandardScaler()
        self.max_capacity_rps = 500
        self.is_trained = False

        # Try to load existing model
        if os.path.exists(model_path):
            self.load_model(model_path)
            logger.info(f"Loaded existing model from {model_path}")
        else:
            logger.warning(f"No model found at {model_path}. Will use simple heuristics.")

    def predict(self, metrics_history, horizon=60):
        """
        Predict congestion level based on historical metrics

        Args:
            metrics_history: List of metric dicts from last 60 seconds
            horizon: How many seconds ahead to predict

        Returns:
            dict with prediction results
        """
        try:
            if len(metrics_history) < 5:
                return self._get_default_prediction()

            # Convert to DataFrame
            df = pd.DataFrame(metrics_history)

            # Get recent trend
            recent_rps = df['requests_per_second'].tail(10).values
            current_rps = recent_rps[-1] if len(recent_rps) > 0 else 0

            # Calculate trend (linear regression on last 10 points)
            if len(recent_rps) >= 3:
                X = np.arange(len(recent_rps)).reshape(-1, 1)
                y = recent_rps
                trend_model = LinearRegression()
                trend_model.fit(X, y)

                # Predict future point
                future_X = np.array([[len(recent_rps) + horizon // 6]]) # Extrapolate
                predicted_rps = float(trend_model.predict(future_X)[0])

                # Add some intelligence based on current metrics
                cpu_avg = df['cpu_usage'].tail(5).mean() if 'cpu_usage' in df.columns else 0
                memory_avg = df['memory_usage'].tail(5).mean() if 'memory_usage' in df.columns else 0

                # Adjust prediction based on system health
                if cpu_avg > 70 or memory_avg > 70:
                    predicted_rps = min(predicted_rps * 1.2, self.max_capacity_rps)

                predicted_rps = max(0, min(predicted_rps, self.max_capacity_rps * 1.2))
            else:
                predicted_rps = current_rps

            # Calculate congestion level
            congestion_level = self.calculate_congestion_level(predicted_rps)
            congestion_category = self.categorize_congestion(congestion_level)

            # Calculate confidence based on trend stability
            variance = np.var(recent_rps) if len(recent_rps) > 1 else 0
            confidence = max(0.5, min(0.95, 1.0 - (variance / 1000)))

            result = {
                'congestion_level': float(congestion_level),
                'congestion_category': congestion_category,
                'predicted_rps': float(predicted_rps),
                'confidence': float(confidence),
                'timestamp': int(pd.Timestamp.now().timestamp() * 1000) + (horizon * 1000)
            }

            logger.info(f"Prediction: {congestion_category} ({congestion_level:.2f}) - {predicted_rps:.1f} RPS")

            return result

        except Exception as e:
            logger.error(f"Error making prediction: {e}")
            return self._get_default_prediction()

    def calculate_congestion_level(self, rps):
        """Map RPS to congestion level (0.0 to 1.0 scale)"""
        level = rps / self.max_capacity_rps
        return float(np.clip(level, 0.0, 1.0))

    def categorize_congestion(self, level):
        """Categorize congestion level into buckets"""
        if level < 0.25:
            return 'low'
        elif level < 0.5:
            return 'medium'
        elif level < 0.75:
            return 'high'
        else:
            return 'critical'

    def load_model(self, path):
        """Load a trained model from disk"""
        try:
            with open(path, 'rb') as f:
                data = pickle.load(f)
                self.model = data.get('model', self.model)
                self.scaler = data.get('scaler', self.scaler)
                self.is_trained = True
            logger.info(f"Model loaded successfully from {path}")
        except Exception as e:
            logger.error(f"Error loading model from {path}: {e}")
            self.is_trained = False

    def save_model(self, path):
        """Save the trained model to disk"""
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'wb') as f:
                pickle.dump({
                    'model': self.model,
                    'scaler': self.scaler
                }, f)
            logger.info(f"Model saved successfully to {path}")
            return True
        except Exception as e:
            logger.error(f"Error saving model to {path}: {e}")
            return False

    def _get_default_prediction(self):
        """Return a default prediction when unable to predict"""
        return {
            'congestion_level': 0.0,
            'congestion_category': 'low',
            'predicted_rps': 0.0,
            'confidence': 0.5,
            'timestamp': int(pd.Timestamp.now().timestamp() * 1000)
        }
