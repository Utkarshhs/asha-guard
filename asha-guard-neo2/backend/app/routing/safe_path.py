"""
A* Heuristic Safe Path Algorithm
Calculates optimal routes avoiding flood hazards
"""

import heapq
import math
import numpy as np
from typing import List, Dict, Tuple, Optional
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

class SafePathCalculator:
    """
    A* pathfinding algorithm with flood risk awareness
    Combines geographical distance with safety scoring
    """
    
    def __init__(self):
        self.grid_resolution = 0.001  # ~100m grid resolution
        self.max_search_radius = 50000  # 50km max search radius
        self.flood_weight = 2.0  # Weight for flood risk in path cost
        self.elevation_weight = 0.5  # Weight for elevation in path cost
        
    def calculate_route(self, start_lat: float, start_lon: float, 
                       end_lat: float, end_lon: float,
                       avoid_floods: bool = True,
                       max_detour_km: float = 50,
                       vehicle_type: str = "motorcycle") -> Dict:
        """
        Calculate safest route between two points
        
        Args:
            start_lat, start_lon: Starting coordinates
            end_lat, end_lon: Destination coordinates  
            avoid_floods: Whether to avoid flood zones
            max_detour_km: Maximum allowed detour distance
            vehicle_type: Type of vehicle (motorcycle, car, walking)
            
        Returns:
            Dictionary containing route information
        """
        
        try:
            # Convert to grid coordinates
            start_grid = self._lat_lon_to_grid(start_lat, start_lon)
            end_grid = self._lat_lon_to_grid(end_lat, end_lon)
            
            # Get risk grid for the area
            risk_grid = self._get_risk_grid(start_lat, start_lon, end_lat, end_lon)
            
            # Run A* algorithm
            path = self._astar_pathfinding(
                start_grid, end_grid, risk_grid, avoid_floods, vehicle_type
            )
            
            if not path:
                return {
                    'status': 'no_route_found',
                    'message': 'No safe route found within constraints',
                    'path': []
                }
            
            # Convert path back to lat/lon
            route_coords = [self._grid_to_lat_lon(node) for node in path]
            
            # Calculate route metrics
            distance_km = self._calculate_path_distance(route_coords)
            duration_minutes = self._estimate_duration(distance_km, vehicle_type)
            safety_score = self._calculate_safety_score(path, risk_grid)
            
            # Identify risk areas along the route
            risk_areas = self._identify_risk_areas(path, risk_grid)
            
            return {
                'status': 'success',
                'path': route_coords,
                'distance_km': round(distance_km, 2),
                'duration_minutes': round(duration_minutes),
                'safety_score': round(safety_score, 2),
                'risk_areas': risk_areas,
                'avoided_floods': avoid_floods,
                'vehicle_type': vehicle_type
            }
            
        except Exception as e:
            logger.error(f"Route calculation failed: {e}")
            return {
                'status': 'error',
                'message': str(e),
                'path': []
            }
    
    def calculate_multi_stop_route(self, start_lat: float, start_lon: float,
                                 patients: List[Dict], inventory: Dict,
                                 max_hours: int = 8) -> Dict:
        """
        Calculate optimal route visiting multiple patients
        
        Args:
            start_lat, start_lon: Starting coordinates
            patients: List of patient locations with priorities and needs
            inventory: Available medical supplies
            max_hours: Maximum time allowed for visits
            
        Returns:
            Dictionary containing multi-stop route information
        """
        
        try:
            # Filter patients based on inventory constraints
            reachable_patients = self._filter_patients_by_inventory(patients, inventory)
            
            if not reachable_patients:
                return {
                    'status': 'no_patients_reachable',
                    'message': 'No patients can be served with current inventory',
                    'optimized_route': [],
                    'unreachable': patients
                }
            
            # Sort patients by priority and distance
            prioritized_patients = self._prioritize_patients(
                start_lat, start_lon, reachable_patients
            )
            
            # Calculate optimal visiting order
            optimized_order = self._optimize_visit_order(
                start_lat, start_lon, prioritized_patients, max_hours
            )
            
            # Generate route segments
            route_segments = []
            current_lat, current_lon = start_lat, start_lon
            total_distance = 0
            total_time = 0
            inventory_used = {}
            
            for patient in optimized_order:
                # Calculate route to this patient
                segment = self.calculate_route(
                    current_lat, current_lon,
                    patient['lat'], patient['lon'],
                    avoid_floods=True
                )
                
                if segment['status'] == 'success':
                    route_segments.append({
                        'patient_id': patient['id'],
                        'patient_name': patient.get('name', f"Patient {patient['id']}"),
                        'route': segment['path'],
                        'distance_km': segment['distance_km'],
                        'duration_minutes': segment['duration_minutes'],
                        'priority': patient['priority'],
                        'medical_needs': patient['medical_needs']
                    })
                    
                    # Update totals
                    total_distance += segment['distance_km']
                    total_time += segment['duration_minutes']
                    
                    # Update inventory
                    for need in patient['medical_needs']:
                        if need in inventory:
                            inventory_used[need] = inventory_used.get(need, 0) + 1
                            inventory[need] -= 1
                    
                    # Update current position
                    current_lat, current_lon = patient['lat'], patient['lon']
            
            # Calculate return route
            return_route = self.calculate_route(
                current_lat, current_lon, start_lat, start_lon,
                avoid_floods=True
            )
            
            if return_route['status'] == 'success':
                route_segments.append({
                    'type': 'return',
                    'route': return_route['path'],
                    'distance_km': return_route['distance_km'],
                    'duration_minutes': return_route['duration_minutes']
                })
                total_distance += return_route['distance_km']
                total_time += return_route['duration_minutes']
            
            return {
                'status': 'success',
                'optimized_route': optimized_order,
                'route_segments': route_segments,
                'total_distance_km': round(total_distance, 2),
                'total_time_hours': round(total_time / 60, 2),
                'patients_visited': len(optimized_order),
                'inventory_used': inventory_used,
                'unreachable': [p for p in patients if p not in reachable_patients]
            }
            
        except Exception as e:
            logger.error(f"Multi-stop route calculation failed: {e}")
            return {
                'status': 'error',
                'message': str(e),
                'optimized_route': []
            }
    
    def get_risk_zones(self, lat1: float, lon1: float, lat2: float, lon2: float,
                      zoom_level: int = 12) -> List[Dict]:
        """
        Get flood risk zones for a bounding box
        
        Args:
            lat1, lon1: Top-left coordinates
            lat2, lon2: Bottom-right coordinates  
            zoom_level: Map zoom level for detail
            
        Returns:
            List of risk zone polygons
        """
        
        try:
            # Generate grid for the bounding box
            grid_points = self._generate_bounding_grid(lat1, lon1, lat2, lon2, zoom_level)
            
            risk_zones = []
            
            for point in grid_points:
                lat, lon = point
                risk_score = self._get_point_risk_score(lat, lon)
                
                if risk_score > 0.3:  # Only include moderate to high risk areas
                    risk_zones.append({
                        'center': {'lat': lat, 'lon': lon},
                        'risk_score': round(risk_score, 2),
                        'risk_level': self._risk_score_to_level(risk_score),
                        'radius_km': 0.5,  # 500m radius around point
                        'last_updated': datetime.utcnow().isoformat()
                    })
            
            return risk_zones
            
        except Exception as e:
            logger.error(f"Risk zone generation failed: {e}")
            return []
    
    def get_evacuation_routes(self, lat: float, lon: float, radius_km: float = 10) -> List[Dict]:
        """
        Get pre-calculated evacuation routes for high-risk areas
        
        Args:
            lat, lon: Center coordinates
            radius_km: Search radius for evacuation points
            
        Returns:
            List of evacuation routes
        """
        
        try:
            # Find safe evacuation points
            evacuation_points = self._find_evacuation_points(lat, lon, radius_km)
            
            evacuation_routes = []
            
            for point in evacuation_points:
                route = self.calculate_route(
                    lat, lon, point['lat'], point['lon'],
                    avoid_floods=True, max_detour_km=radius_km * 2
                )
                
                if route['status'] == 'success':
                    evacuation_routes.append({
                        'destination': point,
                        'route': route['path'],
                        'distance_km': route['distance_km'],
                        'duration_minutes': route['duration_minutes'],
                        'safety_score': route['safety_score'],
                        'capacity': point.get('capacity', 100),
                        'facilities': point.get('facilities', [])
                    })
            
            # Sort by safety score and distance
            evacuation_routes.sort(key=lambda x: (x['safety_score'], x['distance_km']))
            
            return evacuation_routes
            
        except Exception as e:
            logger.error(f"Evacuation route generation failed: {e}")
            return []
    
    # Helper methods
    
    def _lat_lon_to_grid(self, lat: float, lon: float) -> Tuple[int, int]:
        """Convert lat/lon to grid coordinates"""
        grid_x = int((lon + 180) / self.grid_resolution)
        grid_y = int((lat + 90) / self.grid_resolution)
        return (grid_x, grid_y)
    
    def _grid_to_lat_lon(self, grid_point: Tuple[int, int]) -> Tuple[float, float]:
        """Convert grid coordinates back to lat/lon"""
        grid_x, grid_y = grid_point
        lon = grid_x * self.grid_resolution - 180
        lat = grid_y * self.grid_resolution - 90
        return (lat, lon)
    
    def _get_risk_grid(self, lat1: float, lon1: float, lat2: float, lon2: float) -> np.ndarray:
        """Generate risk grid for the area between two points"""
        
        # Calculate bounding box with padding
        min_lat, max_lat = min(lat1, lat2) - 0.1, max(lat1, lat2) + 0.1
        min_lon, max_lon = min(lon1, lon2) - 0.1, max(lon1, lon2) + 0.1
        
        # Generate grid dimensions
        grid_width = int((max_lon - min_lon) / self.grid_resolution)
        grid_height = int((max_lat - min_lat) / self.grid_resolution)
        
        # Initialize risk grid
        risk_grid = np.zeros((grid_height, grid_width))
        
        # Fill with risk scores (simplified - would use real flood data)
        for i in range(grid_height):
            for j in range(grid_width):
                lat = min_lat + i * self.grid_resolution
                lon = min_lon + j * self.grid_resolution
                risk_grid[i, j] = self._get_point_risk_score(lat, lon)
        
        return risk_grid
    
    def _get_point_risk_score(self, lat: float, lon: float) -> float:
        """Get flood risk score for a specific point"""
        
        # Simplified risk calculation - in production would use real flood data
        elevation = self._get_elevation(lat, lon)
        river_distance = self._get_river_distance(lat, lon)
        
        # Base risk from elevation and river proximity
        elevation_risk = max(0, 1.0 - elevation / 500)  # Higher risk at lower elevation
        river_risk = max(0, 1.0 - river_distance / 10)  # Higher risk near rivers
        
        # Combine risks
        combined_risk = (elevation_risk * 0.6 + river_risk * 0.4)
        
        return min(1.0, combined_risk)
    
    def _get_elevation(self, lat: float, lon: float) -> float:
        """Get elevation for coordinates (simplified)"""
        # In production, would call elevation API
        return np.random.uniform(100, 300)
    
    def _get_river_distance(self, lat: float, lon: float) -> float:
        """Get distance to nearest river (simplified)"""
        # In production, would use GIS river data
        return np.random.uniform(0.5, 10.0)
    
    def _astar_pathfinding(self, start: Tuple[int, int], goal: Tuple[int, int],
                          risk_grid: np.ndarray, avoid_floods: bool,
                          vehicle_type: str) -> List[Tuple[int, int]]:
        """A* pathfinding algorithm implementation"""
        
        def heuristic(a: Tuple[int, int], b: Tuple[int, int]) -> float:
            """Euclidean distance heuristic"""
            return math.sqrt((a[0] - b[0])**2 + (a[1] - b[1])**2)
        
        def get_neighbors(node: Tuple[int, int]) -> List[Tuple[int, int]]:
            """Get valid neighboring nodes"""
            x, y = node
            neighbors = []
            
            for dx in [-1, 0, 1]:
                for dy in [-1, 0, 1]:
                    if dx == 0 and dy == 0:
                        continue
                    
                    nx, ny = x + dx, y + dy
                    
                    # Check bounds
                    if (0 <= nx < risk_grid.shape[1] and 
                        0 <= ny < risk_grid.shape[0]):
                        neighbors.append((nx, ny))
            
            return neighbors
        
        def get_cost(from_node: Tuple[int, int], to_node: Tuple[int, int]) -> float:
            """Calculate movement cost between nodes"""
            
            # Base distance cost
            distance_cost = heuristic(from_node, to_node)
            
            if not avoid_floods:
                return distance_cost
            
            # Get risk at destination
            grid_y, grid_x = to_node[1], to_node[0]
            if 0 <= grid_x < risk_grid.shape[1] and 0 <= grid_y < risk_grid.shape[0]:
                risk_score = risk_grid[grid_y, grid_x]
            else:
                risk_score = 0.5  # Default risk for out-of-bounds
            
            # Adjust cost based on risk
            risk_cost = risk_score * self.flood_weight
            
            # Vehicle-specific adjustments
            if vehicle_type == "walking":
                risk_cost *= 1.5  # Walking is more vulnerable
            elif vehicle_type == "car":
                risk_cost *= 0.8  # Cars are more protected
            
            return distance_cost + risk_cost
        
        # A* algorithm
        open_set = []
        heapq.heappush(open_set, (0, start))
        
        came_from = {}
        g_score = {start: 0}
        f_score = {start: heuristic(start, goal)}
        
        while open_set:
            current = heapq.heappop(open_set)[1]
            
            if current == goal:
                # Reconstruct path
                path = []
                while current in came_from:
                    path.append(current)
                    current = came_from[current]
                path.append(start)
                return path[::-1]
            
            for neighbor in get_neighbors(current):
                tentative_g_score = g_score[current] + get_cost(current, neighbor)
                
                if neighbor not in g_score or tentative_g_score < g_score[neighbor]:
                    came_from[neighbor] = current
                    g_score[neighbor] = tentative_g_score
                    f_score[neighbor] = tentative_g_score + heuristic(neighbor, goal)
                    
                    if neighbor not in [item[1] for item in open_set]:
                        heapq.heappush(open_set, (f_score[neighbor], neighbor))
        
        return []  # No path found
    
    def _calculate_path_distance(self, path_coords: List[Tuple[float, float]]) -> float:
        """Calculate total distance of path in kilometers"""
        total_distance = 0
        
        for i in range(1, len(path_coords)):
            lat1, lon1 = path_coords[i-1]
            lat2, lon2 = path_coords[i]
            
            # Haversine formula
            distance = self._haversine_distance(lat1, lon1, lat2, lon2)
            total_distance += distance
        
        return total_distance
    
    def _haversine_distance(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate distance between two points using Haversine formula"""
        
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
    
    def _estimate_duration(self, distance_km: float, vehicle_type: str) -> float:
        """Estimate travel duration in minutes"""
        
        speeds = {
            "walking": 5,      # km/h
            "motorcycle": 40,  # km/h
            "car": 30,         # km/h (considering flood conditions)
            "bicycle": 15      # km/h
        }
        
        speed = speeds.get(vehicle_type, 30)  # Default to car speed
        hours = distance_km / speed
        return hours * 60
    
    def _calculate_safety_score(self, path: List[Tuple[int, int]], risk_grid: np.ndarray) -> float:
        """Calculate overall safety score for the path"""
        
        if not path:
            return 0.0
        
        total_risk = 0
        
        for node in path:
            grid_y, grid_x = node[1], node[0]
            if 0 <= grid_x < risk_grid.shape[1] and 0 <= grid_y < risk_grid.shape[0]:
                total_risk += risk_grid[grid_y, grid_x]
        
        average_risk = total_risk / len(path)
        safety_score = 1.0 - average_risk  # Invert risk to get safety score
        
        return max(0.0, min(1.0, safety_score))
    
    def _identify_risk_areas(self, path: List[Tuple[int, int]], risk_grid: np.ndarray) -> List[Dict]:
        """Identify high-risk areas along the path"""
        
        risk_areas = []
        risk_threshold = 0.6
        
        for i, node in enumerate(path):
            grid_y, grid_x = node[1], node[0]
            
            if 0 <= grid_x < risk_grid.shape[1] and 0 <= grid_y < risk_grid.shape[0]:
                risk_score = risk_grid[grid_y, grid_x]
                
                if risk_score >= risk_threshold:
                    lat, lon = self._grid_to_lat_lon(node)
                    risk_areas.append({
                        'position': i,
                        'lat': lat,
                        'lon': lon,
                        'risk_score': round(risk_score, 2),
                        'risk_level': self._risk_score_to_level(risk_score)
                    })
        
        return risk_areas
    
    def _risk_score_to_level(self, risk_score: float) -> str:
        """Convert risk score to risk level"""
        if risk_score < 0.2:
            return 'LOW'
        elif risk_score < 0.5:
            return 'MEDIUM'
        elif risk_score < 0.8:
            return 'HIGH'
        else:
            return 'CRITICAL'
    
    def _filter_patients_by_inventory(self, patients: List[Dict], inventory: Dict) -> List[Dict]:
        """Filter patients that can be served with current inventory"""
        
        reachable = []
        
        for patient in patients:
            needs = patient.get('medical_needs', [])
            can_serve = True
            
            for need in needs:
                if inventory.get(need, 0) <= 0:
                    can_serve = False
                    break
            
            if can_serve:
                reachable.append(patient)
        
        return reachable
    
    def _prioritize_patients(self, start_lat: float, start_lon: float,
                           patients: List[Dict]) -> List[Dict]:
        """Sort patients by priority and distance"""
        
        def priority_score(patient):
            priority_map = {'critical': 4, 'high': 3, 'medium': 2, 'low': 1}
            priority = priority_map.get(patient.get('priority', 'medium'), 2)
            
            # Calculate distance
            distance = self._haversine_distance(
                start_lat, start_lon,
                patient['lat'], patient['lon']
            )
            
            # Combine priority and distance (higher is better)
            return priority * 100 - distance
        
        return sorted(patients, key=priority_score, reverse=True)
    
    def _optimize_visit_order(self, start_lat: float, start_lon: float,
                             patients: List[Dict], max_hours: int) -> List[Dict]:
        """Optimize the order of patient visits within time constraints"""
        
        # Simple greedy approach - visit highest priority patients first
        # In production, would use more sophisticated optimization
        
        optimized_order = []
        current_lat, current_lon = start_lat, start_lon
        total_time = 0
        remaining_patients = patients.copy()
        
        while remaining_patients and total_time < max_hours * 60:
            # Find best next patient
            best_patient = None
            best_score = -1
            
            for patient in remaining_patients:
                # Calculate time to reach this patient
                route = self.calculate_route(
                    current_lat, current_lon,
                    patient['lat'], patient['lon'],
                    avoid_floods=True
                )
                
                if route['status'] == 'success':
                    # Score based on priority and time
                    priority_map = {'critical': 4, 'high': 3, 'medium': 2, 'low': 1}
                    priority = priority_map.get(patient.get('priority', 'medium'), 2)
                    
                    # Add 30 minutes for patient visit
                    total_visit_time = route['duration_minutes'] + 30
                    
                    if total_time + total_visit_time <= max_hours * 60:
                        score = priority * 100 - route['duration_minutes']
                        
                        if score > best_score:
                            best_score = score
                            best_patient = patient
                            best_route = route
                            best_visit_time = total_visit_time
            
            if best_patient:
                optimized_order.append(best_patient)
                remaining_patients.remove(best_patient)
                total_time += best_visit_time
                current_lat, current_lon = best_patient['lat'], best_patient['lon']
            else:
                break
        
        return optimized_order
    
    def _generate_bounding_grid(self, lat1: float, lon1: float, lat2: float, lon2: float,
                               zoom_level: int) -> List[Tuple[float, float]]:
        """Generate grid points for bounding box"""
        
        # Calculate grid resolution based on zoom level
        resolution = 0.1 / (2 ** (zoom_level - 10))
        
        points = []
        lat = min(lat1, lat2)
        while lat <= max(lat1, lat2):
            lon = min(lon1, lon2)
            while lon <= max(lon1, lon2):
                points.append((lat, lon))
                lon += resolution
            lat += resolution
        
        return points
    
    def _find_evacuation_points(self, lat: float, lon: float, radius_km: float) -> List[Dict]:
        """Find safe evacuation points"""
        
        # Simplified evacuation points - in production would use real shelter data
        evacuation_points = []
        
        # Generate points in different directions
        for angle in range(0, 360, 45):
            rad = math.radians(angle)
            
            for distance in [radius_km * 0.5, radius_km, radius_km * 1.5]:
                # Calculate evacuation point coordinates
                earth_radius = 6371
                new_lat = lat + (distance / earth_radius) * math.cos(rad) * 180 / math.pi
                new_lon = lon + (distance / earth_radius) * math.sin(rad) * 180 / math.pi / math.cos(lat * math.pi / 180)
                
                # Check if this is a safe location
                risk_score = self._get_point_risk_score(new_lat, new_lon)
                
                if risk_score < 0.3:  # Low risk area
                    evacuation_points.append({
                        'lat': new_lat,
                        'lon': new_lon,
                        'distance_km': distance,
                        'risk_score': risk_score,
                        'capacity': np.random.randint(50, 200),
                        'facilities': ['medical', 'shelter', 'water']
                    })
        
        return evacuation_points
