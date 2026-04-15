import os
import sys
import pandas as pd
import numpy as np
from prophet import Prophet
import pickle
import logging

# Add parent directory to path to impxort data_generator
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from data.data_generator import TrafficDataGenerator

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class CongestionModelTrainer:
    """
    Trainer for Prophet-based congestion prediction model
    """

    def __init__(self):
        self.model = None
        self.training_data = None

    def train(self, hours=24, output_path='trained_models/prophet_model.pkl'):
        """
        Train a Prophet model for congestion prediction

        Args:
            hours: Number of hours of synthetic data to generate
            output_path: Path to save the trained model

        Returns:
            Prophet model
        """
        logger.info(f"Starting model training with {hours} hours of data...")

        # Step 1: Generate synthetic training data
        logger.info("Generating synthetic training data...")
        generator = TrafficDataGenerator()
        self.training_data = generator.generate_training_data(hours=hours)

        logger.info(f"Generated {len(self.training_data)} datapoints")
        logger.info(f"Data shape: {self.training_data.shape}")
        logger.info(f"\nData summary:\n{self.training_data[['requests_per_second', 'cpu_usage', 'memory_usage']].describe()}")

        # Step 2: Prepare data for Prophet
        logger.info("\nPreparing data for Prophet...")
        df = self.training_data[['ds', 'requests_per_second', 'cpu_usage', 'memory_usage', 'queue_length']].copy()
        df.rename(columns={'requests_per_second': 'y'}, inplace=True)

        # Step 3: Initialize and configure Prophet model
        logger.info("Initializing Prophet model...")
        self.model = Prophet(
            seasonality_mode='multiplicative',  # Traffic patterns multiply with baseline
            changepoint_prior_scale=0.05,        # Flexibility in trend changes
            seasonality_prior_scale=10.0,        # Weight for seasonality
            interval_width=0.95,                 # 95% confidence intervals
            daily_seasonality=False,             # Disable daily (we have short-term patterns)
            weekly_seasonality=False,            # Disable weekly
            yearly_seasonality=False,            # Disable yearly
        )

        # Add custom seasonality for traffic patterns
        # Hourly patterns (every hour)
        self.model.add_seasonality(
            name='hourly',
            period=3600,  # 1 hour in seconds
            fourier_order=5
        )

        # Add regressors (additional features)
        logger.info("Adding regressors...")
        self.model.add_regressor('cpu_usage')
        self.model.add_regressor('memory_usage')
        self.model.add_regressor('queue_length')

        # Step 4: Train the model
        logger.info("\nTraining model (this may take a few minutes)...")
        self.model.fit(df)

        logger.info("Model training completed!")

        # Step 5: Evaluate model performance
        logger.info("\nEvaluating model performance...")
        self._evaluate_model(df)

        # Step 6: Save the model
        logger.info(f"\nSaving model to {output_path}...")
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        with open(output_path, 'wb') as f:
            pickle.dump(self.model, f)

        logger.info(f"Model saved successfully to {output_path}")

        return self.model

    def _evaluate_model(self, df):
        """Evaluate model performance on training data"""
        # Make predictions on training data
        forecast = self.model.predict(df)

        # Calculate metrics
        actual = df['y'].values
        predicted = forecast['yhat'].values

        mae = np.mean(np.abs(actual - predicted))
        rmse = np.sqrt(np.mean((actual - predicted) ** 2))
        mape = np.mean(np.abs((actual - predicted) / (actual + 1e-10))) * 100  # Avoid division by zero

        logger.info(f"\nTraining Performance Metrics:")
        logger.info(f"  MAE (Mean Absolute Error): {mae:.2f} RPS")
        logger.info(f"  RMSE (Root Mean Squared Error): {rmse:.2f} RPS")
        logger.info(f"  MAPE (Mean Absolute Percentage Error): {mape:.2f}%")

        # Check prediction quality
        if mape < 15:
            logger.info("  ✓ Excellent prediction accuracy!")
        elif mape < 25:
            logger.info("  ✓ Good prediction accuracy")
        else:
            logger.warning("  ⚠ Prediction accuracy could be improved")

    def retrain_with_real_data(self, real_data_path, output_path='trained_models/prophet_model_real.pkl'):
        """
        Retrain model with real collected data

        Args:
            real_data_path: Path to CSV file with real metrics data
            output_path: Path to save the retrained model

        Returns:
            Prophet model
        """
        logger.info(f"Retraining model with real data from {real_data_path}...")

        # Load real data
        df = pd.read_csv(real_data_path)

        # Ensure required columns exist
        required_columns = ['ds', 'requests_per_second', 'cpu_usage', 'memory_usage', 'queue_length']
        if not all(col in df.columns for col in required_columns):
            raise ValueError(f"Real data must contain columns: {required_columns}")

        # Convert timestamp if needed
        if 'timestamp' in df.columns and 'ds' not in df.columns:
            df['ds'] = pd.to_datetime(df['timestamp'], unit='ms')

        # Prepare data
        df = df[required_columns].copy()
        df.rename(columns={'requests_per_second': 'y'}, inplace=True)

        # Train model (same configuration as before)
        self.model = Prophet(
            seasonality_mode='multiplicative',
            changepoint_prior_scale=0.05,
            seasonality_prior_scale=10.0,
            daily_seasonality=False,
            weekly_seasonality=False,
            yearly_seasonality=False,
        )

        self.model.add_seasonality(name='hourly', period=3600, fourier_order=5)
        self.model.add_regressor('cpu_usage')
        self.model.add_regressor('memory_usage')
        self.model.add_regressor('queue_length')

        logger.info("Training model with real data...")
        self.model.fit(df)

        # Evaluate
        self._evaluate_model(df)

        # Save
        with open(output_path, 'wb') as f:
            pickle.dump(self.model, f)

        logger.info(f"Retrained model saved to {output_path}")

        return self.model


def train_model(hours=24, output_path='trained_models/prophet_model.pkl'):
    """
    Convenience function to train a new model

    Args:
        hours: Number of hours of synthetic data to generate
        output_path: Path to save the trained model

    Returns:
        Trained Prophet model
    """
    trainer = CongestionModelTrainer()
    model = trainer.train(hours=hours, output_path=output_path)
    return model


if __name__ == '__main__':
    # Train a new model with 24 hours of data
    print("="*60)
    print("CONGESTION PREDICTION MODEL TRAINER")
    print("="*60)

    model = train_model(hours=24, output_path='trained_models/prophet_model.pkl')

    print("\n" + "="*60)
    print("TRAINING COMPLETE!")
    print("="*60)
    print("\nModel is ready for use in the congestion prediction system.")
    print("You can now start the Flask API server to serve predictions.")
