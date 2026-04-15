from flask import Flask, request, jsonify
from flask_cors import CORS
from model.simple_predictor import SimplePredictor
from data.data_generator import generate_and_save_training_data
import os
import logging
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(
    level=getattr(logging, os.getenv('LOG_LEVEL', 'INFO')),
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

MODEL_PATH = os.getenv('MODEL_PATH', 'trained_models/simple_model.pkl')

# SimplePredictor requires no pre-training — starts instantly
predictor = SimplePredictor(model_path=MODEL_PATH)


@app.route('/health', methods=['GET'])
def health():
    # SimplePredictor works via heuristics even without a saved model file
    # so this always returns 200, unblocking the backend's depends_on check
    return jsonify({
        'status': 'healthy',
        'model_loaded': predictor.is_trained,
        'model_path': MODEL_PATH
    }), 200


@app.route('/predict', methods=['POST'])
def predict():
    try:
        data = request.get_json()

        if not data or 'metrics' not in data:
            return jsonify({'error': 'Missing required field: metrics'}), 400

        metrics = data['metrics']
        horizon = data.get('horizon', 60)

        if not isinstance(metrics, list) or len(metrics) == 0:
            return jsonify({'error': 'metrics must be a non-empty array'}), 400

        if len(metrics) < 10:
            logger.warning(f"Received only {len(metrics)} datapoints. Recommend at least 60.")

        prediction = predictor.predict(metrics, horizon=horizon)

        logger.info(
            f"Prediction: {prediction['congestion_category']} "
            f"({prediction['congestion_level']:.2f}) - "
            f"{prediction['predicted_rps']:.1f} RPS"
        )

        return jsonify(prediction), 200

    except Exception as e:
        logger.error(f"Error in /predict: {e}")
        return jsonify({'error': 'Internal server error', 'message': str(e)}), 500


@app.route('/train', methods=['POST'])
def train():
    # SimplePredictor has no offline training step — kept for API compatibility
    # with any frontend buttons that call this endpoint
    try:
        data = request.get_json() or {}
        hours = data.get('hours', 24)

        if not isinstance(hours, int) or hours < 1 or hours > 168:
            return jsonify({'error': 'hours must be an integer between 1 and 168'}), 400

        return jsonify({
            'status': 'success',
            'model_path': MODEL_PATH,
            'message': 'SimplePredictor uses online learning — no offline training required.'
        }), 200

    except Exception as e:
        logger.error(f"Error in /train: {e}")
        return jsonify({'error': 'Internal server error', 'message': str(e)}), 500


@app.route('/generate-data', methods=['POST'])
def generate_data():
    try:
        data = request.get_json() or {}
        hours = data.get('hours', 24)
        output_path = data.get('output_path', 'training_data.csv')

        if not isinstance(hours, int) or hours < 1 or hours > 168:
            return jsonify({'error': 'hours must be an integer between 1 and 168'}), 400

        logger.info(f"Generating {hours} hours of synthetic data...")
        df = generate_and_save_training_data(hours=hours, output_path=output_path)

        return jsonify({
            'status': 'success',
            'datapoints': len(df),
            'output_path': output_path
        }), 200

    except Exception as e:
        logger.error(f"Error in /generate-data: {e}")
        return jsonify({'error': 'Internal server error', 'message': str(e)}), 500


@app.route('/', methods=['GET'])
def index():
    return jsonify({
        'name': 'ML Congestion Prediction Service',
        'version': '1.0.0',
        'endpoints': {
            'GET /health': 'Health check',
            'POST /predict': 'Predict congestion level',
            'POST /train': 'No-op (SimplePredictor)',
            'POST /generate-data': 'Generate synthetic training data'
        },
        'model_loaded': predictor.is_trained
    }), 200


@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Endpoint not found'}), 404


@app.errorhandler(500)
def internal_error(error):
    logger.error(f"Internal server error: {error}")
    return jsonify({'error': 'Internal server error'}), 500


if __name__ == '__main__':
    port = int(os.getenv('FLASK_PORT', 5000))
    debug = os.getenv('FLASK_ENV') == 'development'

    logger.info(f"Starting ML Congestion Prediction Service on port {port}")
    logger.info(f"Model path: {MODEL_PATH}")
    logger.info(f"Model loaded: {predictor.is_trained}")

    app.run(host='0.0.0.0', port=port, debug=debug)