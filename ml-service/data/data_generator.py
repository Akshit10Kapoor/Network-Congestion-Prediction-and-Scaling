import numpy as np
import pandas as pd
from datetime import datetime, timedelta

class TrafficDataGenerator:
    """Generate synthetic traffic data for training the ML model"""

    def __init__(self):
        self.patterns = {
            'normal': self._generate_normal,
            'gradual_increase': self._generate_gradual_increase,
            'spike': self._generate_spike,
            'burst': self._generate_burst,
            'oscillating': self._generate_oscillating
        }

    def generate_training_data(self, hours=24):
        """
        Generate synthetic traffic data for training

        Args:
            hours: Number of hours of data to generate

        Returns:
            DataFrame with traffic metrics
        """
        # Generate timestamps (1 second intervals)
        start_time = datetime.now() - timedelta(hours=hours)
        timestamps = pd.date_range(start=start_time, periods=hours*3600, freq='S')

        data = []
        total_points = len(timestamps)

        # Mix different patterns throughout the time period
        for i, ts in enumerate(timestamps):
            pattern = self._choose_pattern(i, total_points)
            rps = self.patterns[pattern](i, total_points)

            # Simulate dependent metrics
            cpu = self._simulate_cpu(rps)
            memory = self._simulate_memory(rps)
            response_time = self._simulate_response_time(rps)
            queue_length = self._simulate_queue(rps)
            error_rate = self._simulate_errors(rps)
            active_workers = self._calculate_workers(rps)

            data.append({
                'timestamp': int(ts.timestamp() * 1000),  # milliseconds
                'ds': ts,  # For Prophet
                'requests_per_second': max(0, rps),  # Ensure non-negative
                'cpu_usage': cpu,
                'memory_usage': memory,
                'avg_response_time': response_time,
                'queue_length': queue_length,
                'error_rate': error_rate,
                'active_workers': active_workers,
            })

        df = pd.DataFrame(data)

        # Add derived features
        df['requests_delta'] = df['requests_per_second'].diff().fillna(0)
        df['trend'] = df['requests_per_second'].rolling(window=30, min_periods=1).mean()

        return df

    def _choose_pattern(self, index, total):
        """Choose traffic pattern based on time progression"""
        progress = index / total

        if progress < 0.2:
            return 'normal'
        elif progress < 0.4:
            return 'gradual_increase'
        elif progress < 0.6:
            return 'spike'
        elif progress < 0.8:
            return 'burst'
        else:
            return 'oscillating'

    def _generate_normal(self, index, total):
        """Steady traffic with random variation"""
        base = 50
        noise = np.random.normal(0, 10)
        return base + noise

    def _generate_gradual_increase(self, index, total):
        """Linear increase in traffic"""
        # Calculate position within this pattern's section
        section_size = total * 0.2
        local_index = (index - int(total * 0.2)) % section_size

        base = 50 + (local_index / section_size) * 250  # Increase from 50 to 300
        noise = np.random.normal(0, 5)
        return base + noise

    def _generate_spike(self, index, total):
        """Sudden spikes in traffic"""
        # Spike every 200 seconds for 30 seconds
        if index % 200 < 30:
            base = np.random.normal(500, 50)
        else:
            base = np.random.normal(50, 10)
        return base

    def _generate_burst(self, index, total):
        """Short bursts of high traffic"""
        # Burst every 60 seconds for 10 seconds
        if index % 60 < 10:
            base = np.random.normal(400, 30)
        else:
            base = np.random.normal(50, 10)
        return base

    def _generate_oscillating(self, index, total):
        """Sine wave pattern"""
        period = 120  # 2-minute cycles
        amplitude = 100
        baseline = 150

        sine_value = np.sin(index * 2 * np.pi / period)
        return baseline + amplitude * sine_value + np.random.normal(0, 5)

    def _simulate_cpu(self, rps):
        """CPU increases with load"""
        # CPU scales with RPS (max 500 rps = 80% CPU)
        base = (rps / 500) * 80
        noise = np.random.normal(0, 5)
        return np.clip(base + noise, 0, 100)

    def _simulate_memory(self, rps):
        """Memory increases slowly with load"""
        base = 30 + (rps / 500) * 40  # 30-70% range
        noise = np.random.normal(0, 3)
        return np.clip(base + noise, 0, 100)

    def _simulate_response_time(self, rps):
        """Response time increases exponentially with load"""
        if rps < 100:
            base = 50  # 50ms
        elif rps < 200:
            base = 100  # 100ms
        elif rps < 300:
            base = 200  # 200ms
        else:
            # Exponential increase at high load
            base = 500 + (rps - 300) * 2

        # Add exponential noise for variability
        noise = np.random.exponential(20)
        return max(10, base + noise)

    def _simulate_queue(self, rps):
        """Queue builds up at high load"""
        if rps < 200:
            return 0
        else:
            # Queue grows as we exceed capacity
            base = (rps - 200) * 0.5
            noise = np.random.normal(0, 5)
            return max(0, int(base + noise))

    def _simulate_errors(self, rps):
        """Error rate increases at high load"""
        if rps < 300:
            return np.random.uniform(0, 0.01)  # 0-1% error rate
        else:
            # Higher error rate when overloaded
            return np.random.uniform(0.01, 0.05)  # 1-5% error rate

    def _calculate_workers(self, rps):
        """Workers scale with load"""
        if rps < 100:
            return 2
        elif rps < 200:
            return 4
        elif rps < 300:
            return 6
        else:
            return 8


def generate_and_save_training_data(hours=24, output_path='training_data.csv'):
    """
    Generate and save training data to CSV

    Args:
        hours: Number of hours of data to generate
        output_path: Path to save the CSV file
    """
    generator = TrafficDataGenerator()
    df = generator.generate_training_data(hours=hours)
    df.to_csv(output_path, index=False)
    print(f"Generated {len(df)} datapoints ({hours} hours) and saved to {output_path}")
    print(f"\nData summary:")
    print(df[['requests_per_second', 'cpu_usage', 'memory_usage', 'avg_response_time']].describe())
    return df


if __name__ == '__main__':
    # Generate 24 hours of training data
    df = generate_and_save_training_data(hours=24, output_path='training_data.csv')
