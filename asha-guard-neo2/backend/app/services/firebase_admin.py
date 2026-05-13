"""
Firebase Admin SDK Integration
Handles real-time SOS pings and opportunistic micro-sync
"""

import os
import json
from typing import Dict, List, Optional, Any
from datetime import datetime
import logging
from firebase_admin import credentials, initialize_app, get_app, firestore
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

class FirebaseService:
    """Service for interacting with Firebase Firestore for real-time operations"""
    
    def __init__(self):
        self.app = None
        self.db = None
        self._credentials_path = os.environ.get('FIREBASE_CREDENTIALS_PATH')
        self._project_id = os.environ.get('FIREBASE_PROJECT_ID')
    
    def initialize(self):
        """Initialize Firebase Admin SDK"""
        try:
            if self._credentials_path and os.path.exists(self._credentials_path):
                # Use credentials file
                cred = credentials.Certificate(self._credentials_path)
                self.app = initialize_app(cred, name='ashaguard-backend')
            else:
                # Use environment variables (for production)
                firebase_config = {
                    'projectId': self._project_id,
                    'apiKey': os.environ.get('FIREBASE_API_KEY'),
                    'authDomain': f"{self._project_id}.firebaseapp.com",
                    'databaseURL': f"https://{self._project_id}-default-rtdb.firebaseio.com",
                    'storageBucket': f"{self._project_id}.appspot.com",
                    'messagingSenderId': os.environ.get('FIREBASE_MESSAGING_SENDER_ID'),
                    'appId': os.environ.get('FIREBASE_APP_ID')
                }
                
                # For server-side, we need service account credentials
                if not self._credentials_path:
                    # Try to create from environment variables
                    service_account_info = {
                        'type': 'service_account',
                        'project_id': self._project_id,
                        'private_key_id': os.environ.get('FIREBASE_PRIVATE_KEY_ID'),
                        'private_key': os.environ.get('FIREBASE_PRIVATE_KEY', '').replace('\\n', '\n'),
                        'client_email': os.environ.get('FIREBASE_CLIENT_EMAIL'),
                        'client_id': os.environ.get('FIREBASE_CLIENT_ID'),
                        'auth_uri': 'https://accounts.google.com/o/oauth2/auth',
                        'token_uri': 'https://oauth2.googleapis.com/token'
                    }
                    
                    cred = credentials.Certificate(service_account_info)
                    self.app = initialize_app(cred, name='ashaguard-backend')
            
            self.db = firestore.client()
            logger.info("✅ Firebase Admin SDK initialized successfully")
            
        except Exception as e:
            logger.error(f"❌ Failed to initialize Firebase: {e}")
            # Create a mock service for development
            self.db = MockFirestore()
            logger.warning("⚠️ Using mock Firebase service for development")
    
    def get_db(self):
        """Get Firestore database instance"""
        if not self.db:
            self.initialize()
        return self.db
    
    # SOS and Emergency Operations
    
    def create_sos_ping(self, worker_id: str, location: Dict[str, float], 
                       emergency_type: str = 'flood', message: str = '') -> str:
        """Create an SOS ping from ASHA worker"""
        try:
            db = self.get_db()
            
            sos_data = {
                'worker_id': worker_id,
                'location': {
                    'latitude': location.get('lat'),
                    'longitude': location.get('lon')
                },
                'emergency_type': emergency_type,
                'message': message,
                'timestamp': datetime.utcnow().isoformat(),
                'status': 'active',
                'acknowledged': False,
                'response_team': None,
                'estimated_arrival': None
            }
            
            # Create document with auto-generated ID
            doc_ref = db.collection('sos_pings').document()
            doc_ref.set(sos_data)
            
            logger.info(f"✅ SOS ping created: {doc_ref.id} for worker: {worker_id}")
            return doc_ref.id
            
        except Exception as e:
            logger.error(f"❌ Failed to create SOS ping: {e}")
            raise
    
    def get_active_sos_pings(self, lat: float, lon: float, radius_km: float = 50) -> List[Dict[str, Any]]:
        """Get active SOS pings within a radius"""
        try:
            db = self.get_db()
            
            # Get all active SOS pings
            sos_pings = db.collection('sos_pings').where('status', '==', 'active').stream()
            
            active_pings = []
            
            for ping_doc in sos_pings:
                ping_data = ping_doc.to_dict()
                ping_data['id'] = ping_doc.id
                
                # Check if within radius
                ping_location = ping_data.get('location', {})
                ping_lat = ping_location.get('latitude')
                ping_lon = ping_location.get('longitude')
                
                if ping_lat and ping_lon:
                    distance = self._calculate_distance(lat, lon, ping_lat, ping_lon)
                    if distance <= radius_km:
                        ping_data['distance_km'] = round(distance, 2)
                        active_pings.append(ping_data)
            
            # Sort by distance
            active_pings.sort(key=lambda x: x['distance_km'])
            
            return active_pings
            
        except Exception as e:
            logger.error(f"❌ Failed to get active SOS pings: {e}")
            return []
    
    def acknowledge_sos_ping(self, sos_id: str, response_team: str, 
                             estimated_arrival: str = None) -> bool:
        """Acknowledge an SOS ping"""
        try:
            db = self.get_db()
            
            update_data = {
                'acknowledged': True,
                'response_team': response_team,
                'acknowledged_at': datetime.utcnow().isoformat()
            }
            
            if estimated_arrival:
                update_data['estimated_arrival'] = estimated_arrival
            
            db.collection('sos_pings').document(sos_id).update(update_data)
            
            logger.info(f"✅ SOS ping acknowledged: {sos_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to acknowledge SOS ping: {e}")
            return False
    
    def resolve_sos_ping(self, sos_id: str, resolution_notes: str = '') -> bool:
        """Resolve an SOS ping"""
        try:
            db = self.get_db()
            
            update_data = {
                'status': 'resolved',
                'resolved_at': datetime.utcnow().isoformat(),
                'resolution_notes': resolution_notes
            }
            
            db.collection('sos_pings').document(sos_id).update(update_data)
            
            logger.info(f"✅ SOS ping resolved: {sos_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to resolve SOS ping: {e}")
            return False
    
    # Real-time Location Tracking
    
    def update_worker_location(self, worker_id: str, lat: float, lon: float, 
                              battery_level: int = None, network_status: str = 'unknown') -> bool:
        """Update ASHA worker location in real-time"""
        try:
            db = self.get_db()
            
            location_data = {
                'latitude': lat,
                'longitude': lon,
                'timestamp': datetime.utcnow().isoformat(),
                'network_status': network_status
            }
            
            if battery_level is not None:
                location_data['battery_level'] = battery_level
            
            # Update worker location document
            db.collection('worker_locations').document(worker_id).set(location_data, merge=True)
            
            logger.info(f"✅ Worker location updated: {worker_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to update worker location: {e}")
            return False
    
    def get_nearby_workers(self, lat: float, lon: float, radius_km: float = 10) -> List[Dict[str, Any]]:
        """Get nearby ASHA workers for peer support"""
        try:
            db = self.get_db()
            
            # Get all worker locations
            worker_locations = db.collection('worker_locations').stream()
            
            nearby_workers = []
            
            for location_doc in worker_locations:
                location_data = location_doc.to_dict()
                location_data['worker_id'] = location_doc.id
                
                # Calculate distance
                worker_lat = location_data.get('latitude')
                worker_lon = location_data.get('longitude')
                
                if worker_lat and worker_lon:
                    distance = self._calculate_distance(lat, lon, worker_lat, worker_lon)
                    if distance <= radius_km:
                        location_data['distance_km'] = round(distance, 2)
                        nearby_workers.append(location_data)
            
            # Sort by distance
            nearby_workers.sort(key=lambda x: x['distance_km'])
            
            return nearby_workers
            
        except Exception as e:
            logger.error(f"❌ Failed to get nearby workers: {e}")
            return []
    
    # Safe Routes and Risk Data
    
    def store_safe_routes(self, worker_id: str, routes: List[Dict[str, Any]]) -> bool:
        """Store calculated safe routes for offline access"""
        try:
            db = self.get_db()
            
            routes_data = {
                'worker_id': worker_id,
                'routes': routes,
                'generated_at': datetime.utcnow().isoformat(),
                'expires_at': (datetime.utcnow().timestamp() + 3600 * 2)  # 2 hours expiry
            }
            
            db.collection('safe_routes').document(worker_id).set(routes_data)
            
            logger.info(f"✅ Safe routes stored for worker: {worker_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to store safe routes: {e}")
            return False
    
    def get_safe_routes(self, worker_id: str) -> Optional[Dict[str, Any]]:
        """Get stored safe routes for worker"""
        try:
            db = self.get_db()
            
            routes_doc = db.collection('safe_routes').document(worker_id).get()
            
            if routes_doc.exists:
                routes_data = routes_doc.to_dict()
                
                # Check if routes are still valid
                expires_at = routes_data.get('expires_at', 0)
                if datetime.utcnow().timestamp() < expires_at:
                    return routes_data
                else:
                    logger.info(f"⚠️ Safe routes expired for worker: {worker_id}")
                    return None
            
            return None
            
        except Exception as e:
            logger.error(f"❌ Failed to get safe routes: {e}")
            return None
    
    # Opportunistic Sync Queue
    
    def queue_sync_data(self, worker_id: str, data_type: str, data: Dict[str, Any]) -> str:
        """Queue data for opportunistic sync when connectivity is available"""
        try:
            db = self.get_db()
            
            sync_item = {
                'worker_id': worker_id,
                'data_type': data_type,  # 'patient_update', 'sos_ping', 'location_update'
                'data': data,
                'queued_at': datetime.utcnow().isoformat(),
                'sync_status': 'pending',
                'retry_count': 0
            }
            
            doc_ref = db.collection('sync_queue').document()
            doc_ref.set(sync_item)
            
            logger.info(f"✅ Data queued for sync: {doc_ref.id}")
            return doc_ref.id
            
        except Exception as e:
            logger.error(f"❌ Failed to queue sync data: {e}")
            raise
    
    def get_pending_sync_items(self, worker_id: str) -> List[Dict[str, Any]]:
        """Get pending sync items for a worker"""
        try:
            db = self.get_db()
            
            sync_items = db.collection('sync_queue').where('worker_id', '==', worker_id).where('sync_status', '==', 'pending').stream()
            
            pending_items = []
            
            for item_doc in sync_items:
                item_data = item_doc.to_dict()
                item_data['id'] = item_doc.id
                pending_items.append(item_data)
            
            return pending_items
            
        except Exception as e:
            logger.error(f"❌ Failed to get pending sync items: {e}")
            return []
    
    def mark_sync_completed(self, sync_id: str) -> bool:
        """Mark sync item as completed"""
        try:
            db = self.get_db()
            
            db.collection('sync_queue').document(sync_id).update({
                'sync_status': 'completed',
                'synced_at': datetime.utcnow().isoformat()
            })
            
            logger.info(f"✅ Sync item marked as completed: {sync_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to mark sync as completed: {e}")
            return False
    
    # Helper Methods
    
    def _calculate_distance(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate distance between two points using Haversine formula"""
        import math
        
        R = 6371  # Earth's radius in kilometers
        
        lat1_rad = math.radians(lat1)
        lon1_rad = math.radians(lon1)
        lat2_rad = math.radians(lat2)
        lon2_rad = math.radians(lon2)
        
        dlat = lat2_rad - lat1_rad
        dlon = lon2_rad - lon1_rad
        
        a = math.sin(dlat/2)**2 + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon/2)**2
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
        
        return R * c


class MockFirestore:
    """Mock Firestore for development when Firebase is not configured"""
    
    def __init__(self):
        self.collections = {}
    
    def collection(self, collection_name):
        return MockCollection(self.collections, collection_name)


class MockCollection:
    """Mock Firestore Collection"""
    
    def __init__(self, collections, name):
        self.collections = collections
        self.name = name
        if name not in collections:
            collections[name] = {}
    
    def document(self, doc_id=None):
        return MockDocument(self.collections, self.name, doc_id)
    
    def where(self, field, op, value):
        # Mock filtering - just return all documents
        return MockQuery(self.collections[self.name])
    
    def stream(self):
        return [MockDocument(self.collections, self.name, doc_id) 
                for doc_id in self.collections.get(self.name, {})]


class MockDocument:
    """Mock Firestore Document"""
    
    def __init__(self, collections, collection_name, doc_id):
        self.collections = collections
        self.collection_name = collection_name
        self.id = doc_id or f"mock_doc_{len(self.collections.get(collection_name, {}))}"
    
    def set(self, data, merge=False):
        if self.collection_name not in self.collections:
            self.collections[self.collection_name] = {}
        self.collections[self.collection_name][self.id] = data
    
    def update(self, data):
        if self.collection_name in self.collections and self.id in self.collections[self.collection_name]:
            self.collections[self.collection_name][self.id].update(data)
    
    def get(self):
        if self.collection_name in self.collections and self.id in self.collections[self.collection_name]:
            return MockDocumentSnapshot(self.collections[self.collection_name][self.id], True)
        return MockDocumentSnapshot({}, False)
    
    def to_dict(self):
        return self.collections.get(self.collection_name, {}).get(self.id, {})


class MockDocumentSnapshot:
    """Mock Firestore Document Snapshot"""
    
    def __init__(self, data, exists):
        self.data = data
        self.exists = exists
    
    def to_dict(self):
        return self.data


class MockQuery:
    """Mock Firestore Query"""
    
    def __init__(self, documents):
        self.documents = documents
    
    def stream(self):
        return [MockDocumentSnapshot(doc, True) for doc in self.documents.values()]


# Global instance
_firebase_service = None

def initialize_firebase():
    """Initialize Firebase service"""
    global _firebase_service
    if not _firebase_service:
        _firebase_service = FirebaseService()
    _firebase_service.initialize()

def get_firebase_service() -> FirebaseService:
    """Get Firebase service instance"""
    global _firebase_service
    if not _firebase_service:
        _firebase_service = FirebaseService()
    return _firebase_service
