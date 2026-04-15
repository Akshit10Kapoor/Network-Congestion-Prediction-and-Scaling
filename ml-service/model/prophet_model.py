import pickle
import os
import pandas as pd
import numpy as np
from prophet import Prophet
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ProphetPredictor:
    """
    Prophet-based time-series predictor for network congestion
    """

    def __init__(self, model_path='trained_models/prophet_model.pkl'):
        self.model_path = model_path
        self.model = None
        self.max_capacity_rps = 500  # Maximum requests per second capacity

        # Try to load existing model
        if os.path.exists(model_path):
            self.load_model(model_path)
            logger.info(f"Loaded existing model from {model_path}")
        else:
            logger.warning(f"No model found at {model_path}. Please train a model first.")

    def predict(self, metrics_history, horizon=60):
        """
        Predict congestion level based on historical metrics

        Args:
            metrics_history: List of metric dicts from last 60-120 seconds
            horizon: How many seconds ahead to predict (default: 60)

        Returns:
            dict with prediction results:
            {
                'congestion_level': float (0.0 to 1.0),
                'congestion_category': str ('low', 'medium', 'high', 'critical'),
                'predicted_rps': float,
                'confidence': float,
                'timestamp': int (predicted timestamp in ms)
            }
        """
        if self.model is None:
            logger.error("No model loaded. Cannot make predictions.")
            # Return default low congestion
            return {
                'congestion_level': 0.0,
                'congestion_category': 'low',
                'predicted_rps': 0,
                'confidence': 0.0,
                'timestamp': int(pd.Timestamp.now().timestamp() * 1000)
            }

        try:
            # Convert metrics history to DataFrame
            df = pd.DataFrame(metrics_history)

            if len(df) < 10:
                logger.warning(f"Insufficient data for prediction ({len(df)} points). Need at least 10.")
                return self._get_default_prediction()

            # Prepare data for Prophet
            df['ds'] = pd.to_datetime(df['timestamp'], unit='ms')
            df['y'] = df['requests_per_second']

            # Make future dataframe
            last_timestamp = df['ds'].iloc[-1]
            future_timestamp = last_timestamp + pd.Timedelta(seconds=horizon)

            future = pd.DataFrame({'ds': [future_timestamp]})

            # Add regressors if available
            if 'cpu_usage' in df.columns:
                # Use last known value for future prediction
                future['cpu_usage'] = df['cpu_usage'].iloc[-1]

            if 'memory_usage' in df.columns:
                future['memory_usage'] = df['memory_usage'].iloc[-1]

            if 'queue_length' in df.columns:
                future['queue_length'] = df['queue_length'].iloc[-1]

            # Make prediction
            forecast = self.model.predict(future)

            predicted_rps = max(0, forecast.iloc[0]['yhat'])  # Ensure non-negative

            # Calculate confidence interval width
            confidence_interval = forecast.iloc[0]['yhat_upper'] - forecast.iloc[0]['yhat_lower']
            # Normalize confidence (smaller interval = higher confidence)
            confidence = max(0.0, min(1.0, 1.0 - (confidence_interval / predicted_rps) if predicted_rps > 0 else 0.5))

            # Calculate congestion level (0.0 to 1.0)
            congestion_level = self.calculate_congestion_level(predicted_rps)
            congestion_category = self.categorize_congestion(congestion_level)

            result = {
                'congestion_level': float(congestion_level),
                'congestion_category': congestion_category,
                'predicted_rps': float(predicted_rps),
                'confidence': float(confidence),
                'timestamp': int(future_timestamp.timestamp() * 1000)
            }

            logger.info(f"Prediction: {congestion_category} ({congestion_level:.2f}) - {predicted_rps:.1f} RPS")

            return result

        except Exception as e:
            logger.error(f"Error making prediction: {e}")
            return self._get_default_prediction()

    def calculate_congestion_level(self, rps):
        """
        Map RPS to congestion level (0.0 to 1.0 scale)

        Args:
            rps: Requests per second

        Returns:
            float between 0.0 and 1.0
        """
        level = rps / self.max_capacity_rps
        return float(np.clip(level, 0.0, 1.0))

    def categorize_congestion(self, level):
        """
        Categorize congestion level into buckets

        Args:
            level: Congestion level (0.0 to 1.0)

        Returns:
            str: 'low', 'medium', 'high', or 'critical'
        """
        if level < 0.25:
            return 'low'
        elif level < 0.5:
            return 'medium'
        elif level < 0.75:
            return 'high'
        else:
            return 'critical'

    def load_model(self, path):
        """Load a trained Prophet model from disk"""
        try:
            with open(path, 'rb') as f:
                self.model = pickle.load(f)
            self.model_path = path
            logger.info(f"Model loaded successfully from {path}")
        except Exception as e:
            logger.error(f"Error loading model from {path}: {e}")
            self.model = None

    def save_model(self, path):
        """Save the trained model to disk"""
        if self.model is None:
            logger.error("No model to save")
            return False

        try:
            # Create directory if it doesn't exist
            os.makedirs(os.path.dirname(path), exist_ok=True)

            with open(path, 'wb') as f:
                pickle.dump(self.model, f)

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
            'confidence': 0.0,
            'timestamp': int(pd.Timestamp.now().timestamp() * 1000)
        }


if __name__ == '__main__':
    # Test the predictor
    predictor = ProphetPredictor()

    # Sample metrics history
    sample_metrics = [
        {
            'timestamp': int((pd.Timestamp.now() - pd.Timedelta(seconds=i)).timestamp() * 1000),
            'requests_per_second': 50 + i * 0.5,
            'cpu_usage': 30 + i * 0.2,
            'memory_usage': 40,
            'queue_length': 0
        }
        for i in range(60, 0, -1)
    ]

    prediction = predictor.predict(sample_metrics, horizon=60)
    print(f"\nPrediction result:")
    print(f"  Congestion Level: {prediction['congestion_level']:.2f}")
    print(f"  Category: {prediction['congestion_category']}")
    print(f"  Predicted RPS: {prediction['predicted_rps']:.1f}")
    print(f"  Confidence: {prediction['confidence']:.2f}")
