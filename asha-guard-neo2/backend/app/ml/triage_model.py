"""
Patient Triage ML Model
Classifies patient priority (LOW, MEDIUM, HIGH, CRITICAL) based on vitals and symptoms
"""

import os
import joblib
import logging
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score

logger = logging.getLogger(__name__)

class TriageModel:
    def __init__(self):
        self.model = None
        self.model_path = os.path.join(os.path.dirname(__file__), '../../models/triage_rf.pkl')
        self.is_trained = False
        
        # Priority mapping
        self.priority_map = {
            0: 'LOW',
            1: 'MEDIUM',
            2: 'HIGH',
            3: 'CRITICAL'
        }
        
        self.load_model()

    def load_model(self):
        """Load pre-trained model if available, otherwise train a new one"""
        try:
            if os.path.exists(self.model_path):
                self.model = joblib.load(self.model_path)
                self.is_trained = True
                logger.info("✅ Triage ML model loaded successfully")
            else:
                logger.warning("⚠️ No pre-trained triage model found. Training a new model on synthetic data...")
                self._train_initial_model()
        except Exception as e:
            logger.error(f"❌ Failed to load triage model: {e}")
            self._train_initial_model()

    def _train_initial_model(self):
        """Train a RandomForest model on synthetic emergency medical data"""
        try:
            # Generate synthetic data
            np.random.seed(42)
            n_samples = 2000
            
            # Features
            age = np.random.uniform(1, 95, n_samples)
            heart_rate = np.random.normal(80, 20, n_samples)
            spo2 = np.random.normal(95, 5, n_samples)
            symptom_severity = np.random.uniform(1, 10, n_samples)
            
            # Bound features realistically
            heart_rate = np.clip(heart_rate, 40, 200)
            spo2 = np.clip(spo2, 50, 100)
            
            # Generate targets based on rules
            y = np.zeros(n_samples)
            for i in range(n_samples):
                # Critical rules
                if spo2[i] < 88 or heart_rate[i] > 140 or heart_rate[i] < 50 or symptom_severity[i] > 8.5:
                    y[i] = 3
                # High rules
                elif spo2[i] < 92 or heart_rate[i] > 120 or age[i] > 80 or symptom_severity[i] > 7:
                    y[i] = 2
                # Medium rules
                elif spo2[i] < 95 or heart_rate[i] > 100 or age[i] < 5 or symptom_severity[i] > 4:
                    y[i] = 1
                # Low rules
                else:
                    y[i] = 0
            
            X = pd.DataFrame({
                'age': age,
                'heart_rate': heart_rate,
                'spo2': spo2,
                'symptom_severity': symptom_severity
            })
            
            # Train model
            self.model = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=42)
            self.model.fit(X, y)
            
            self.is_trained = True
            
            # Save model
            os.makedirs(os.path.dirname(self.model_path), exist_ok=True)
            joblib.dump(self.model, self.model_path)
            logger.info("✅ Initial Triage ML model trained and saved.")
            
        except Exception as e:
            logger.error(f"❌ Failed to train initial triage model: {e}")
            self.model = None

    def predict(self, age: float, heart_rate: float, spo2: float, symptom_severity: float) -> dict:
        """
        Predict patient triage priority
        """
        if not self.is_trained or self.model is None:
            # Fallback heuristic if ML fails
            if spo2 < 90 or symptom_severity > 8:
                return {"priority": "CRITICAL", "confidence": 0.0, "fallback": True}
            return {"priority": "HIGH", "confidence": 0.0, "fallback": True}

        try:
            # Prepare input
            X_input = pd.DataFrame({
                'age': [float(age)],
                'heart_rate': [float(heart_rate)],
                'spo2': [float(spo2)],
                'symptom_severity': [float(symptom_severity)]
            })

            # Predict
            pred_class = self.model.predict(X_input)[0]
            probabilities = self.model.predict_proba(X_input)[0]
            
            priority_label = self.priority_map.get(pred_class, 'UNKNOWN')
            confidence = probabilities[int(pred_class)]

            return {
                "priority": priority_label,
                "confidence": round(float(confidence), 3),
                "probabilities": {
                    "LOW": round(float(probabilities[0]), 3),
                    "MEDIUM": round(float(probabilities[1]), 3),
                    "HIGH": round(float(probabilities[2]), 3),
                    "CRITICAL": round(float(probabilities[3]), 3)
                },
                "fallback": False
            }
            
        except Exception as e:
            logger.error(f"❌ Prediction error: {e}")
            return {"priority": "CRITICAL", "confidence": 0.0, "fallback": True, "error": str(e)}
