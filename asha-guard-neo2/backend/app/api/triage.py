from flask import Blueprint, request, jsonify
from app.ml.triage_model import TriageModel
import logging

logger = logging.getLogger(__name__)

triage_bp = Blueprint('triage', __name__)

# Initialize model
try:
    triage_model = TriageModel()
except Exception as e:
    logger.error(f"Failed to initialize Triage ML model: {e}")
    triage_model = None

@triage_bp.route('/ml/predict-triage', methods=['POST'])
def predict_triage():
    """
    Predict patient triage priority using ML model
    Expected JSON payload:
    {
        "age": 45,
        "heart_rate": 90,
        "spo2": 96,
        "symptom_severity": 4.5
    }
    """
    if not triage_model:
        return jsonify({"error": "ML model is not initialized"}), 500

    try:
        data = request.json
        if not data:
            return jsonify({"error": "No input data provided"}), 400

        # Extract features
        age = data.get('age')
        heart_rate = data.get('heart_rate')
        spo2 = data.get('spo2')
        symptom_severity = data.get('symptom_severity')

        if any(v is None for v in [age, heart_rate, spo2, symptom_severity]):
            return jsonify({"error": "Missing required features"}), 400

        # Predict
        result = triage_model.predict(
            age=age,
            heart_rate=heart_rate,
            spo2=spo2,
            symptom_severity=symptom_severity
        )

        return jsonify(result), 200

    except Exception as e:
        logger.error(f"Prediction API error: {e}")
        return jsonify({"error": str(e)}), 500
