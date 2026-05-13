"""
Flood Forecasting API Endpoints
Provides 48-hour flood predictions using Meta Prophet
"""

from flask import Blueprint, request, jsonify
from datetime import datetime, timedelta
import logging

from app.ml.prophet_model import FloodForecastModel

forecast_bp = Blueprint('forecast', __name__)
logger = logging.getLogger(__name__)

# Initialize model
forecast_model = FloodForecastModel()

@forecast_bp.route('/forecast', methods=['GET'])
def get_flood_forecast():
    """
    Get 48-hour flood forecast for a specific location
    
    Query Parameters:
    - lat: Latitude (required)
    - lon: Longitude (required)
    - hours: Forecast hours (default: 48, max: 360)
    """
    
    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))
        hours = min(int(request.args.get('hours', 48)), 360)
        
        if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
            return jsonify({'error': 'Invalid coordinates'}), 400
            
        # Generate forecast
        forecast_data = forecast_model.predict(lat, lon, hours)
        
        response = {
            'location': {'lat': lat, 'lon': lon},
            'forecast_generated': datetime.utcnow().isoformat(),
            'forecast_hours': hours,
            'predictions': forecast_data,
            'risk_level': calculate_risk_level(forecast_data),
            'confidence_interval': forecast_model.get_confidence_interval()
        }
        
        return jsonify(response)
        
    except ValueError as e:
        return jsonify({'error': f'Invalid parameters: {str(e)}'}), 400
    except Exception as e:
        logger.error(f"Forecast generation failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

@forecast_bp.route('/forecast/batch', methods=['POST'])
def get_batch_forecast():
    """
    Get flood forecasts for multiple locations
    
    Request Body:
    {
        "locations": [
            {"lat": 28.6139, "lon": 77.2090, "name": "Delhi"},
            {"lat": 19.0760, "lon": 72.8777, "name": "Mumbai"}
        ],
        "hours": 48
    }
    """
    
    try:
        data = request.get_json()
        
        if not data or 'locations' not in data:
            return jsonify({'error': 'Missing locations in request body'}), 400
            
        locations = data['locations']
        hours = min(int(data.get('hours', 48)), 360)
        
        if len(locations) > 50:  # Limit batch size
            return jsonify({'error': 'Maximum 50 locations per batch request'}), 400
            
        results = []
        
        for loc in locations:
            try:
                lat = float(loc['lat'])
                lon = float(loc['lon'])
                name = loc.get('name', f"{lat},{lon}")
                
                forecast_data = forecast_model.predict(lat, lon, hours)
                
                results.append({
                    'name': name,
                    'lat': lat,
                    'lon': lon,
                    'predictions': forecast_data,
                    'risk_level': calculate_risk_level(forecast_data)
                })
                
            except Exception as e:
                logger.warning(f"Failed to generate forecast for {loc}: {e}")
                results.append({
                    'name': loc.get('name', 'Unknown'),
                    'error': str(e)
                })
        
        return jsonify({
            'forecast_generated': datetime.utcnow().isoformat(),
            'forecast_hours': hours,
            'locations': results
        })
        
    except Exception as e:
        logger.error(f"Batch forecast failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

@forecast_bp.route('/forecast/historical', methods=['GET'])
def get_historical_forecast():
    """
    Get historical flood data for model training/validation
    
    Query Parameters:
    - lat: Latitude (required)
    - lon: Longitude (required)
    - start_date: Start date (YYYY-MM-DD)
    - end_date: End date (YYYY-MM-DD)
    """
    
    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        historical_data = forecast_model.get_historical_data(lat, lon, start_date, end_date)
        
        return jsonify({
            'location': {'lat': lat, 'lon': lon},
            'period': {'start': start_date, 'end': end_date},
            'data': historical_data
        })
        
    except Exception as e:
        logger.error(f"Historical data retrieval failed: {e}")
        return jsonify({'error': 'Internal server error'}), 500

def calculate_risk_level(predictions):
    """
    Calculate risk level based on forecast predictions
    
    Risk Levels:
    - LOW: < 20% probability of flooding
    - MEDIUM: 20-50% probability
    - HIGH: 50-80% probability
    - CRITICAL: > 80% probability
    """
    
    if not predictions:
        return 'UNKNOWN'
    
    max_risk = max(pred.get('flood_probability', 0) for pred in predictions)
    
    if max_risk < 0.2:
        return 'LOW'
    elif max_risk < 0.5:
        return 'MEDIUM'
    elif max_risk < 0.8:
        return 'HIGH'
    else:
        return 'CRITICAL'
