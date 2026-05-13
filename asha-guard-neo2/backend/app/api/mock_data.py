from flask import Blueprint, jsonify
import random

mock_bp = Blueprint('mock', __name__)

@mock_bp.route('/patients/today', methods=['GET'])
def get_patients_today():
    return jsonify({"count": 50})

@mock_bp.route('/sos/active', methods=['GET'])
def get_sos_active():
    return jsonify({"count": 5})

@mock_bp.route('/routes/recent', methods=['GET'])
def get_routes_recent():
    return jsonify({"count": 12})

def generate_mock_patients(num=50):
    patients = []
    base_lat = 20.2961
    base_lon = 85.8245
    first_names = ["Arjun", "Meera", "Rahul", "Priya", "Amit", "Sneha", "Karan", "Pooja", "Vikram", "Neha", "Ravi", "Anjali", "Suresh", "Kavita", "Ramesh", "Deepa", "Sanjay", "Aarti", "Rajesh", "Geeta"]
    last_names = ["Mohanty", "Das", "Patra", "Nayak", "Rout", "Sahoo", "Mishra", "Panda", "Behera", "Pradhan", "Samal", "Mahapatra", "Dash", "Tripathy", "Satapathy"]
    needs_pool = ["ORS", "Vaccines", "Checkup", "Bandages", "Insulin", "Antibiotics", "First Aid", "Paracetamol", "Water Purifier Tablets", "Antiseptic"]
    
    random.seed(42) # Deterministic for consistent UI during demo
    for i in range(num):
        lat = base_lat + random.uniform(-0.06, 0.06)
        lon = base_lon + random.uniform(-0.06, 0.06)
        name = f"{random.choice(first_names)} {random.choice(last_names)}"
        priority = random.choices(["LOW", "MEDIUM", "HIGH", "CRITICAL"], weights=[0.4, 0.3, 0.2, 0.1])[0]
        num_needs = random.randint(1, 3)
        medical_needs = random.sample(needs_pool, num_needs)
        
        patients.append({
            "id": f"P{str(i+1).zfill(3)}",
            "name": name,
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
            "address": f"Sector {random.randint(1, 15)}, Bhubaneswar Area",
            "priority": priority,
            "medical_needs": medical_needs,
            "offline_status": {
                "last_synced": f"{random.randint(1, 48)} hours ago",
                "battery_level": f"{random.randint(5, 40)}%",
                "is_trackable_offline": True
            }
        })
    return patients

MOCK_PATIENTS = generate_mock_patients(50)

@mock_bp.route('/patients/nearby', methods=['GET'])
def get_patients_nearby():
    return jsonify(MOCK_PATIENTS)

@mock_bp.route('/risk-zones', methods=['GET'])
def get_risk_zones():
    return jsonify([
        {
            "center": {"lat": 20.2900, "lon": 85.8200},
            "risk_level": "CRITICAL",
            "risk_score": 95
        },
        {
            "center": {"lat": 20.3000, "lon": 85.8300},
            "risk_level": "HIGH",
            "risk_score": 75
        },
        {
            "center": {"lat": 20.2800, "lon": 85.8400},
            "risk_level": "HIGH",
            "risk_score": 82
        }
    ])
