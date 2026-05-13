"""
Safe Route Calculation API Endpoints
A* heuristic algorithm for flood-safe navigation
"""

from flask import Blueprint, request, jsonify
from datetime import datetime
import logging

from app.routing.safe_path import SafePathCalculator

routing_bp = Blueprint('routing', __name__)
logger = logging.getLogger(__name__)

# Initialize routing calculator
path_calculator = SafePathCalculator()

@routing_bp.route('/route', methods=['POST'])
def calculate_safe_route():
    """
    Calculate safest route between two points avoiding flood hazards
    
    Request Body:
    {
        "start": {"lat": 28.6139, "lon": 77.2090},
        "end": {"lat": 28.7041, "lon": 77.1025},
        "avoid_floods": true,
        "max_detour_km": 50,
        "vehicle_type": "motorcycle"
    }
    """
    
    try:
        data = request.get_json()
        
        if not data or 'start' not in data or 'end' not in data:
            return jsonify({'error': 'Missing start or end coordinates'}), 400
            
        start = data['start']
        end = data['end']
        
        start_lat = float(start['lat'])
        start_lon = float(start['lon'])
        end_lat = float(end['lat'])
        end_lon = float(end['lon'])
        
        # Validate coordinates
        if not (-90 <= start_lat <= 90) or not (-180 <= start_lon <= 180):
            return jsonify({'error': 'Invalid start coordinates'}), 400
        if not (-90 <= end_lat <= 90) or not (-180 <= end_lon <= 180):
            return jsonify({'error': 'Invalid end coordinates'}), 400
            
        # Routing parameters
        avoid_floods = data.get('avoid_floods', True)
        max_detour_km = data.get('max_detour_km', 50)
        vehicle_type = data.get('vehicle_type', 'motorcycle')
        
        # Calculate safe route
        route_result = path_calculator.calculate_route(
            start_lat, start_lon, end_lat, end_lon,
            avoid_floods=avoid_floods,
            max_detour_km=max_detour_km,
            vehicle_type=vehicle_type
        )
        
        response = {
            'route_calculated': datetime.utcnow().isoformat(),
            'start': {'lat': start_lat, 'lon': start_lon},
            'end': {'lat': end_lat, 'lon': end_lon},
            'route': route_result,
            'safety_score': route_result.get('safety_score', 0),
            'estimated_time_minutes': route_result.get('duration', 0),
            'distance_km': route_result.get('distance', 0),
            'flood_risk_areas': route_result.get('risk_areas', [])
        }
        
        return jsonify(response)
        
    except ValueError as e:
        return jsonify({'error': f'Invalid parameters: {str(e)}'}), 400
    except Exception as e:
        logger.error(f"Route calculation failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

@routing_bp.route('/route/multi-stop', methods=['POST'])
def calculate_multi_stop_route():
    """
    Calculate optimal route visiting multiple patients
    
    Request Body:
    {
        "start": {"lat": 28.6139, "lon": 77.2090},
        "patients": [
            {"id": "P001", "lat": 28.7041, "lon": 77.1025, "priority": "high", "medical_needs": ["ORS", "Vaccines"]},
            {"id": "P002", "lat": 28.6139, "lon": 77.2090, "priority": "medium", "medical_needs": ["Checkup"]}
        ],
        "inventory": {"ORS": 5, "Vaccines": 10, "Bandages": 20},
        "max_hours": 8
    }
    """
    
    try:
        data = request.get_json()
        
        if not data or 'start' not in data or 'patients' not in data:
            return jsonify({'error': 'Missing required fields'}), 400
            
        start = data['start']
        patients = data['patients']
        inventory = data.get('inventory', {})
        max_hours = data.get('max_hours', 8)
        
        start_lat = float(start['lat'])
        start_lon = float(start['lon'])
        
        # Validate patient data
        for patient in patients:
            if 'lat' not in patient or 'lon' not in patient:
                return jsonify({'error': 'Patient missing coordinates'}), 400
                
        # Calculate optimal multi-stop route
        route_result = path_calculator.calculate_multi_stop_route(
            start_lat, start_lon, patients, inventory, max_hours
        )
        
        response = {
            'route_calculated': datetime.utcnow().isoformat(),
            'start': {'lat': start_lat, 'lon': start_lon},
            'patients_visited': len(route_result.get('optimized_route', [])),
            'total_distance_km': route_result.get('total_distance', 0),
            'estimated_time_hours': route_result.get('total_time', 0),
            'route_segments': route_result.get('route_segments', []),
            'unreachable_patients': route_result.get('unreachable', []),
            'inventory_usage': route_result.get('inventory_used', {})
        }
        
        return jsonify(response)
        
    except Exception as e:
        logger.error(f"Multi-stop route calculation failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

@routing_bp.route('/risk-zones', methods=['GET'])
def get_risk_zones():
    """
    Get current flood risk zones for a bounding box
    
    Query Parameters:
    - bbox: "lat1,lon1,lat2,lon2" (required)
    - zoom_level: Map zoom level (default: 12)
    """
    
    try:
        bbox_str = request.args.get('bbox')
        if not bbox_str:
            return jsonify({'error': 'Missing bounding box parameter'}), 400
            
        bbox_parts = [float(x) for x in bbox_str.split(',')]
        if len(bbox_parts) != 4:
            return jsonify({'error': 'Invalid bounding box format'}), 400
            
        lat1, lon1, lat2, lon2 = bbox_parts
        zoom_level = int(request.args.get('zoom_level', 12))
        
        # Get risk zones for the bounding box
        risk_zones = path_calculator.get_risk_zones(lat1, lon1, lat2, lon2, zoom_level)
        
        response = {
            'bounding_box': {'lat1': lat1, 'lon1': lon1, 'lat2': lat2, 'lon2': lon2},
            'zoom_level': zoom_level,
            'risk_zones': risk_zones,
            'generated_at': datetime.utcnow().isoformat()
        }
        
        return jsonify(response)
        
    except Exception as e:
        logger.error(f"Risk zones retrieval failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

@routing_bp.route('/evacuation-routes', methods=['GET'])
def get_evacuation_routes():
    """
    Get pre-calculated evacuation routes for high-risk areas
    
    Query Parameters:
    - lat: Latitude of area (required)
    - lon: Longitude of area (required)
    - radius_km: Search radius (default: 10)
    """
    
    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))
        radius_km = float(request.args.get('radius_km', 10))
        
        evacuation_routes = path_calculator.get_evacuation_routes(lat, lon, radius_km)
        
        response = {
            'center': {'lat': lat, 'lon': lon},
            'radius_km': radius_km,
            'evacuation_routes': evacuation_routes,
            'generated_at': datetime.utcnow().isoformat()
        }
        
        return jsonify(response)
        
    except Exception as e:
        logger.error(f"Evacuation routes retrieval failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500
