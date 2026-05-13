"""
AshaGuard Flask Application Factory
Creates and configures the Flask application with all necessary extensions
"""

from flask import Flask
from flask_cors import CORS
import os

def create_app(config_name=None):
    """Application factory pattern for Flask app"""
    
    app = Flask(__name__)
    
    # Configuration
    app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'ashaguard-dev-key')
    app.config['DEBUG'] = os.environ.get('FLASK_ENV', 'development') == 'development'
    
    # Enable CORS for all routes
    CORS(app, origins=['http://localhost:3000', 'https://ashaguard.org'])
    
    # Register blueprints
    from app.api.forecast import forecast_bp
    from app.api.routing import routing_bp
    from app.api.health import health_bp
    from app.api.mock_data import mock_bp
    from app.api.triage import triage_bp
    
    app.register_blueprint(forecast_bp, url_prefix='/api')
    app.register_blueprint(routing_bp, url_prefix='/api')
    app.register_blueprint(health_bp, url_prefix='/api')
    app.register_blueprint(mock_bp, url_prefix='/api')
    app.register_blueprint(triage_bp, url_prefix='/api')
    
    # Initialize services
    from app.services.firebase_admin import initialize_firebase
    from app.services.supabase_client import initialize_supabase
    
    try:
        initialize_firebase()
        initialize_supabase()
        print("INFO: Firebase and Supabase services initialized successfully")
    except Exception as e:
        print(f"WARNING: Service initialization failed: {e}")
    
    @app.after_request
    def after_request(response):
        """Add security headers and CORS headers"""
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
        response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
        response.headers.add('X-Content-Type-Options', 'nosniff')
        return response
    
    return app
