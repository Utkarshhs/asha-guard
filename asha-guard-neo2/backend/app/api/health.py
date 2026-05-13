"""
Health Check API Endpoint
Monitors system status and service availability
"""

from flask import Blueprint, jsonify
import psutil
import os
from datetime import datetime

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    """System health check endpoint"""
    
    try:
        # System metrics
        cpu_percent = psutil.cpu_percent(interval=1)
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        
        # Service status
        services = {
            'ml_model': check_ml_model(),
            'database': check_database_connection(),
            'external_apis': check_external_apis()
        }
        
        health_data = {
            'status': 'healthy' if all(services.values()) else 'degraded',
            'timestamp': datetime.utcnow().isoformat(),
            'version': '1.0.0',
            'system': {
                'cpu_percent': cpu_percent,
                'memory_percent': memory.percent,
                'disk_percent': disk.percent,
                'uptime': psutil.boot_time()
            },
            'services': services
        }
        
        status_code = 200 if health_data['status'] == 'healthy' else 503
        return jsonify(health_data), status_code
        
    except Exception as e:
        return jsonify({
            'status': 'unhealthy',
            'timestamp': datetime.utcnow().isoformat(),
            'error': str(e)
        }), 500

def check_ml_model():
    """Check if ML model is loaded and ready"""
    try:
        from app.ml.prophet_model import FloodForecastModel
        model = FloodForecastModel()
        return model.is_loaded()
    except:
        return False

def check_database_connection():
    """Check database connectivity"""
    try:
        from app.services.supabase_client import get_supabase_client
        client = get_supabase_client()
        # Simple health query
        client.table('health_check').select('id').limit(1).execute()
        return True
    except:
        return False

def check_external_apis():
    """Check external API availability"""
    try:
        import requests
        # Check OpenWeather API
        response = requests.get('https://api.openweathermap.org/data/2.5/weather?q=Delhi&appid=demo', timeout=5)
        return response.status_code in [200, 401]  # 401 means API is up but key is invalid
    except:
        return False
