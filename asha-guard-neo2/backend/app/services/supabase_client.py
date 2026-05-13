"""
Supabase PostgreSQL Client Integration
Handles medical registries and historical data storage
"""

import os
from typing import Dict, List, Optional, Any
from datetime import datetime
import logging
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

class SupabaseService:
    """Service for interacting with Supabase PostgreSQL database"""
    
    def __init__(self):
        self.client: Optional[Client] = None
        self._url = os.environ.get('SUPABASE_URL')
        self._key = os.environ.get('SUPABASE_ANON_KEY')
    
    def initialize(self):
        """Initialize Supabase client"""
        try:
            if not self._url or not self._key:
                raise ValueError("SUPABASE_URL and SUPABASE_ANON_KEY must be set")
            
            self.client = create_client(self._url, self._key)
            logger.info("✅ Supabase client initialized successfully")
            
        except Exception as e:
            logger.error(f"❌ Failed to initialize Supabase: {e}")
            raise
    
    def get_client(self) -> Client:
        """Get Supabase client instance"""
        if not self.client:
            self.initialize()
        return self.client
    
    # Medical Registry Operations
    
    def create_patient_record(self, patient_data: Dict[str, Any]) -> Dict[str, Any]:
        """Create a new patient record in the medical registry"""
        try:
            client = self.get_client()
            
            # Add metadata
            patient_data.update({
                'created_at': datetime.utcnow().isoformat(),
                'updated_at': datetime.utcnow().isoformat(),
                'status': 'active'
            })
            
            response = client.table('patients').insert(patient_data).execute()
            
            if response.data:
                logger.info(f"✅ Patient record created: {response.data[0]['id']}")
                return response.data[0]
            else:
                raise Exception("Failed to create patient record")
                
        except Exception as e:
            logger.error(f"❌ Failed to create patient record: {e}")
            raise
    
    def get_patient_by_id(self, patient_id: str) -> Optional[Dict[str, Any]]:
        """Get patient record by ID"""
        try:
            client = self.get_client()
            
            response = client.table('patients').select('*').eq('id', patient_id).execute()
            
            if response.data:
                return response.data[0]
            return None
            
        except Exception as e:
            logger.error(f"❌ Failed to get patient {patient_id}: {e}")
            return None
    
    def get_patients_by_location(self, lat: float, lon: float, radius_km: float = 5) -> List[Dict[str, Any]]:
        """Get patients within a specific radius of a location"""
        try:
            client = self.get_client()
            
            # Simple distance query (in production would use PostGIS for better performance)
            response = client.table('patients').select('*').execute()
            
            if not response.data:
                return []
            
            # Filter by distance (client-side filtering for simplicity)
            patients_in_radius = []
            
            for patient in response.data:
                patient_lat = patient.get('latitude')
                patient_lon = patient.get('longitude')
                
                if patient_lat and patient_lon:
                    distance = self._calculate_distance(lat, lon, patient_lat, patient_lon)
                    if distance <= radius_km:
                        patient['distance_km'] = round(distance, 2)
                        patients_in_radius.append(patient)
            
            # Sort by distance
            patients_in_radius.sort(key=lambda x: x['distance_km'])
            
            return patients_in_radius
            
        except Exception as e:
            logger.error(f"❌ Failed to get patients by location: {e}")
            return []
    
    def update_patient_record(self, patient_id: str, update_data: Dict[str, Any]) -> bool:
        """Update patient record"""
        try:
            client = self.get_client()
            
            update_data['updated_at'] = datetime.utcnow().isoformat()
            
            response = client.table('patients').update(update_data).eq('id', patient_id).execute()
            
            if response.data:
                logger.info(f"✅ Patient record updated: {patient_id}")
                return True
            return False
            
        except Exception as e:
            logger.error(f"❌ Failed to update patient {patient_id}: {e}")
            return False
    
    def get_medical_inventory(self, asha_worker_id: str) -> List[Dict[str, Any]]:
        """Get medical inventory for ASHA worker"""
        try:
            client = self.get_client()
            
            response = client.table('medical_inventory').select('*').eq('asha_worker_id', asha_worker_id).execute()
            
            return response.data if response.data else []
            
        except Exception as e:
            logger.error(f"❌ Failed to get medical inventory: {e}")
            return []
    
    def update_medical_inventory(self, asha_worker_id: str, inventory_updates: Dict[str, int]) -> bool:
        """Update medical inventory quantities"""
        try:
            client = self.get_client()
            
            for item_name, quantity_change in inventory_updates.items():
                # Get current inventory
                response = client.table('medical_inventory').select('*').eq('asha_worker_id', asha_worker_id).eq('item_name', item_name).execute()
                
                if response.data:
                    # Update existing record
                    current_quantity = response.data[0]['quantity']
                    new_quantity = max(0, current_quantity + quantity_change)
                    
                    client.table('medical_inventory').update({
                        'quantity': new_quantity,
                        'updated_at': datetime.utcnow().isoformat()
                    }).eq('asha_worker_id', asha_worker_id).eq('item_name', item_name).execute()
                else:
                    # Create new record
                    if quantity_change > 0:
                        client.table('medical_inventory').insert({
                            'asha_worker_id': asha_worker_id,
                            'item_name': item_name,
                            'quantity': quantity_change,
                            'created_at': datetime.utcnow().isoformat(),
                            'updated_at': datetime.utcnow().isoformat()
                        }).execute()
            
            logger.info(f"✅ Medical inventory updated for ASHA worker: {asha_worker_id}")
            return True
            
        except Exception as e:
            logger.error(f"❌ Failed to update medical inventory: {e}")
            return False
    
    # Historical Weather Data Operations
    
    def store_weather_data(self, weather_data: Dict[str, Any]) -> bool:
        """Store historical weather data"""
        try:
            client = self.get_client()
            
            weather_data['timestamp'] = datetime.utcnow().isoformat()
            
            response = client.table('historical_weather').insert(weather_data).execute()
            
            if response.data:
                logger.info(f"✅ Weather data stored for location: {weather_data.get('latitude')}, {weather_data.get('longitude')}")
                return True
            return False
            
        except Exception as e:
            logger.error(f"❌ Failed to store weather data: {e}")
            return False
    
    def get_weather_history(self, lat: float, lon: float, start_date: str, end_date: str) -> List[Dict[str, Any]]:
        """Get historical weather data for a location and date range"""
        try:
            client = self.get_client()
            
            response = client.table('historical_weather').select('*').eq('latitude', lat).eq('longitude', lon).gte('timestamp', start_date).lte('timestamp', end_date).order('timestamp', desc=False).execute()
            
            return response.data if response.data else []
            
        except Exception as e:
            logger.error(f"❌ Failed to get weather history: {e}")
            return []
    
    # ASHA Worker Operations
    
    def get_asha_worker(self, worker_id: str) -> Optional[Dict[str, Any]]:
        """Get ASHA worker information"""
        try:
            client = self.get_client()
            
            response = client.table('asha_workers').select('*').eq('id', worker_id).execute()
            
            if response.data:
                return response.data[0]
            return None
            
        except Exception as e:
            logger.error(f"❌ Failed to get ASHA worker {worker_id}: {e}")
            return None
    
    def update_asha_location(self, worker_id: str, lat: float, lon: float) -> bool:
        """Update ASHA worker location"""
        try:
            client = self.get_client()
            
            response = client.table('asha_workers').update({
                'last_known_latitude': lat,
                'last_known_longitude': lon,
                'last_location_update': datetime.utcnow().isoformat()
            }).eq('id', worker_id).execute()
            
            if response.data:
                logger.info(f"✅ ASHA worker location updated: {worker_id}")
                return True
            return False
            
        except Exception as e:
            logger.error(f"❌ Failed to update ASHA worker location: {e}")
            return False
    
    def get_active_asha_workers(self, lat: float, lon: float, radius_km: float = 20) -> List[Dict[str, Any]]:
        """Get active ASHA workers within a radius"""
        try:
            client = self.get_client()
            
            response = client.table('asha_workers').select('*').eq('status', 'active').execute()
            
            if not response.data:
                return []
            
            # Filter by distance
            workers_in_radius = []
            
            for worker in response.data:
                worker_lat = worker.get('last_known_latitude')
                worker_lon = worker.get('last_known_longitude')
                
                if worker_lat and worker_lon:
                    distance = self._calculate_distance(lat, lon, worker_lat, worker_lon)
                    if distance <= radius_km:
                        worker['distance_km'] = round(distance, 2)
                        workers_in_radius.append(worker)
            
            # Sort by distance
            workers_in_radius.sort(key=lambda x: x['distance_km'])
            
            return workers_in_radius
            
        except Exception as e:
            logger.error(f"❌ Failed to get active ASHA workers: {e}")
            return []
    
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

# Global instance
_supabase_service = None

def get_supabase_client() -> Client:
    """Get Supabase client instance"""
    global _supabase_service
    if not _supabase_service:
        _supabase_service = SupabaseService()
    return _supabase_service.get_client()

def initialize_supabase():
    """Initialize Supabase service"""
    global _supabase_service
    if not _supabase_service:
        _supabase_service = SupabaseService()
    _supabase_service.initialize()
