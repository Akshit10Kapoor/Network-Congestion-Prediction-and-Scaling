import pandas as pd
import numpy as np


class MetricsPreprocessor:
    """
    Preprocessor for metrics data - feature engineering and data cleaning
    """

    def __init__(self):
        self.feature_names = [
            'requests_per_second',
            'cpu_usage',
            'memory_usage',
            'avg_response_time',
            'queue_length',
            'error_rate',
            'active_workers'
        ]

    def preprocess(self, metrics_data):
        """
        Preprocess metrics data for ML model

        Args:
            metrics_data: List of metric dicts or DataFrame

        Returns:
            DataFrame with preprocessed features
        """
        # Convert to DataFrame if needed
        if isinstance(metrics_data, list):
            df = pd.DataFrame(metrics_data)
        else:
            df = metrics_data.copy()

        # Ensure timestamp column
        if 'timestamp' in df.columns and 'ds' not in df.columns:
            df['ds'] = pd.to_datetime(df['timestamp'], unit='ms')

        # Handle missing values
        df = self._handle_missing_values(df)

        # Add derived features
        df = self._add_derived_features(df)

        # Remove outliers
        df = self._remove_outliers(df)

        # Normalize features (optional)
        # df = self._normalize_features(df)

        return df

    def _handle_missing_values(self, df):
        """Handle missing values in the data"""
        # Forward fill then backward fill
        for col in self.feature_names:
            if col in df.columns:
                df[col] = df[col].fillna(method='ffill').fillna(method='bfill').fillna(0)

        return df

    def _add_derived_features(self, df):
        """Add derived features for better predictions"""
        # Request rate change (delta)
        if 'requests_per_second' in df.columns:
            df['requests_delta'] = df['requests_per_second'].diff().fillna(0)

            # Moving averages
            df['rps_ma_5'] = df['requests_per_second'].rolling(window=5, min_periods=1).mean()
            df['rps_ma_30'] = df['requests_per_second'].rolling(window=30, min_periods=1).mean()

            # Trend (is traffic increasing or decreasing?)
            df['trend'] = df['rps_ma_5'] - df['rps_ma_30']

        # CPU load velocity
        if 'cpu_usage' in df.columns:
            df['cpu_delta'] = df['cpu_usage'].diff().fillna(0)

        # Memory load velocity
        if 'memory_usage' in df.columns:
            df['memory_delta'] = df['memory_usage'].diff().fillna(0)

        # Response time trend
        if 'avg_response_time' in df.columns:
            df['response_time_ma'] = df['avg_response_time'].rolling(window=10, min_periods=1).mean()

        # Load indicator (combined metric)
        if all(col in df.columns for col in ['requests_per_second', 'cpu_usage', 'avg_response_time']):
            df['load_indicator'] = (
                (df['requests_per_second'] / 500) * 0.5 +  # Normalize RPS
                (df['cpu_usage'] / 100) * 0.3 +             # CPU weight
                (df['avg_response_time'] / 1000) * 0.2      # Response time weight
            )

        return df

    def _remove_outliers(self, df, threshold=3):
        """Remove outliers using z-score method"""
        numeric_columns = df.select_dtypes(include=[np.number]).columns

        for col in numeric_columns:
            if col in self.feature_names:
                mean = df[col].mean()
                std = df[col].std()

                if std > 0:
                    z_scores = np.abs((df[col] - mean) / std)
                    # Cap outliers instead of removing (to preserve time series continuity)
                    df.loc[z_scores > threshold, col] = mean + (threshold * std * np.sign(df[col] - mean))

        return df

    def _normalize_features(self, df):
        """Normalize features to 0-1 range"""
        for col in self.feature_names:
            if col in df.columns:
                min_val = df[col].min()
                max_val = df[col].max()

                if max_val > min_val:
                    df[f'{col}_normalized'] = (df[col] - min_val) / (max_val - min_val)

        return df

    def validate_metrics(self, metrics_data):
        """
        Validate that metrics data has required fields

        Args:
            metrics_data: List of metric dicts

        Returns:
            tuple: (is_valid, error_message)
        """
        if not metrics_data or len(metrics_data) == 0:
            return False, "Metrics data is empty"

        required_fields = ['timestamp', 'requests_per_second']

        # Check first item
        sample = metrics_data[0]

        missing_fields = [field for field in required_fields if field not in sample]

        if missing_fields:
            return False, f"Missing required fields: {missing_fields}"

        return True, None


if __name__ == '__main__':
    # Test the preprocessor
    sample_metrics = [
        {
            'timestamp': 1000 * i,
            'requests_per_second': 50 + i * 0.5,
            'cpu_usage': 30 + i * 0.2,
            'memory_usage': 40,
            'avg_response_time': 100,
            'queue_length': 0,
            'error_rate': 0.01,
            'active_workers': 2
        }
        for i in range(60)
    ]

    preprocessor = MetricsPreprocessor()

    # Validate
    is_valid, error = preprocessor.validate_metrics(sample_metrics)
    print(f"Validation: {is_valid}, Error: {error}")

    # Preprocess
    df = preprocessor.preprocess(sample_metrics)
    print(f"\nPreprocessed data shape: {df.shape}")
    print(f"\nDerived features added:")
    print(df.columns.tolist())
    print(f"\nSample row:")
    print(df.iloc[0])
