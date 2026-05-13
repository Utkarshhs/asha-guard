#!/usr/bin/env python3
"""
AshaGuard Backend Server
Main entry point for the Flask application
"""

import os
from app import create_app
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = create_app()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_ENV', 'development') == 'development'
    
    print(f"INFO: AshaGuard Backend Server starting on port {port}")
    print(f"INFO: Debug mode: {debug}")
    print(f"INFO: Environment: {os.environ.get('FLASK_ENV', 'development')}")
    
    app.run(host='0.0.0.0', port=port, debug=debug)
