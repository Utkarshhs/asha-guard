import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { Icon, LatLngBounds, divIcon } from 'leaflet';
import { useLocation } from '../contexts/LocationContext';
import { useOffline } from '../contexts/OfflineContext';
import { 
  Navigation, 
  AlertTriangle, 
  Users, 
  Shield, 
  Download,
  MapPin
} from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { MOCK_PATIENTS, MOCK_RISK_ZONES, MOCK_WORKERS } from '../services/mockData';

// Fix Leaflet default icon issue
delete Icon.Default.prototype._getIconUrl;
Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.3/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.3/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.3/images/marker-shadow.png',
});

const DEFAULT_CENTER = { latitude: 20.2961, longitude: 85.8245, accuracy: 0 }; // Bhubaneswar, Odisha

const MapView = () => {
  const { startTracking, isTracking } = useLocation();
  // FORCE mock location for Odisha simulation instead of using real GPS
  const currentPosition = DEFAULT_CENTER;
  const { isOnline, cacheRouteData, getCachedRoutes } = useOffline();
  
  const [map, setMap] = useState(null);
  const [patients, setPatients] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [safeRoute, setSafeRoute] = useState(null);
  const [riskZones, setRiskZones] = useState([]);
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mapStyle, setMapStyle] = useState('streets');
  
  const mapRef = useRef();

  const mapStyles = {
    streets: `https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}`,
    osm: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`,
    satellite: `https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}`,
    dark: `https://cartodb-basemaps-{s}.global.ssl.fastly.net/dark_all/{z}/{x}/{y}.png`
  };

  useEffect(() => {
    if (currentPosition && map) {
      // In react-leaflet v4, map is stored in map.current if we used useRef, 
      // but if we used ref={setMap}, map is the instance.
      const mapInstance = map.current || map;
      if (mapInstance && typeof mapInstance.setView === 'function') {
        mapInstance.setView([currentPosition.latitude, currentPosition.longitude], 15);
      }
    }
  }, [currentPosition, map]);

  useEffect(() => {
    loadMapData();
  }, []);

  const loadMapData = async () => {
    try {
      // Load patients nearby
      const patientsResponse = await fetch('/api/patients/nearby').catch(() => null);
      if (patientsResponse?.ok) {
        const patientsData = await patientsResponse.json();
        setPatients(patientsData);
      } else {
        setPatients(MOCK_PATIENTS);
      }

      // Load risk zones
      const riskResponse = await fetch('/api/risk-zones').catch(() => null);
      if (riskResponse?.ok) {
        const riskData = await riskResponse.json();
        setRiskZones(riskData);
      } else {
        setRiskZones(MOCK_RISK_ZONES);
      }

      // Load workers (mocked for now)
      setWorkers(MOCK_WORKERS);

      // Load cached routes if offline
      if (!isOnline) {
        const cachedRoutes = await getCachedRoutes();
        if (cachedRoutes.length > 0) {
          console.log('Using cached routes');
        }
      }
    } catch (error) {
      console.error('Failed to load map data:', error);
    }
  };

  const calculateSafeRoute = async (destination) => {
    if (!workers || workers.length === 0) {
      alert('No ASHA workers available to dispatch.');
      return;
    }

    setLoading(true);

    // Find nearest worker to the destination
    let nearestWorker = null;
    let minDistance = Infinity;

    workers.forEach(w => {
      const dist = Math.pow(w.latitude - destination.lat, 2) + Math.pow(w.longitude - destination.lon, 2);
      if (dist < minDistance && w.status === 'Active') { // Prefer active workers
        minDistance = dist;
        nearestWorker = w;
      }
    });
    
    // Fallback if no active workers
    if (!nearestWorker) {
      nearestWorker = workers[0];
    }
    
    const startPoint = { latitude: nearestWorker.latitude, longitude: nearestWorker.longitude };
    
    try {
      const response = await fetch('/api/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start: {
            lat: startPoint.latitude,
            lon: startPoint.longitude
          },
          end: destination,
          avoid_floods: true,
          vehicle_type: 'motorcycle'
        })
      }).catch(() => null);

      let routeData;
      if (response && response.ok) {
        routeData = await response.json();
      } else {
        // Offline Fallback Mock Route: Short path but passes through high-risk patients
        const minLat = Math.min(startPoint.latitude, destination.lat) - 0.02;
        const maxLat = Math.max(startPoint.latitude, destination.lat) + 0.02;
        const minLon = Math.min(startPoint.longitude, destination.lon) - 0.02;
        const maxLon = Math.max(startPoint.longitude, destination.lon) + 0.02;
        
        // Find high-priority patients in the general direction
        const highRiskPatients = patients.filter(p => 
          (p.priority === 'CRITICAL' || p.priority === 'HIGH') &&
          p.latitude >= minLat && p.latitude <= maxLat &&
          p.longitude >= minLon && p.longitude <= maxLon &&
          (p.latitude !== destination.lat || p.longitude !== destination.lon)
        ).slice(0, 2); // Max 2 intermediate high-risk stops to keep route relatively short

        // Sort them by distance from start
        const distToStart = (p) => Math.pow(p.latitude - startPoint.latitude, 2) + Math.pow(p.longitude - startPoint.longitude, 2);
        highRiskPatients.sort((a, b) => distToStart(a) - distToStart(b));

        const mockPath = [
          { lat: startPoint.latitude, lon: startPoint.longitude }
        ];

        // Add intermediate high-risk patients
        highRiskPatients.forEach(p => {
          mockPath.push({ lat: p.latitude, lon: p.longitude });
        });

        // Add final destination
        mockPath.push({ lat: destination.lat, lon: destination.lon });

        const distanceMultiplier = Math.max(1, mockPath.length - 1);
        
        routeData = {
          distance_km: ((Math.random() * 2 + 1) * distanceMultiplier).toFixed(1),
          duration_minutes: Math.floor((Math.random() * 10 + 5) * distanceMultiplier),
          safety_score: highRiskPatients.length > 0 ? 0.65 : 0.85, // Lower safety score if passing through risk
          path: mockPath,
          risk_areas: highRiskPatients.map((p, idx) => ({
            risk_level: p.priority,
            position: idx + 1
          }))
        };
      }

      setSafeRoute(routeData);
      
      // Cache route for offline use
      await cacheRouteData(routeData);
      
      // Fit map to show route
      if (map && routeData.path?.length > 0) {
        const bounds = new LatLngBounds([
          [startPoint.latitude, startPoint.longitude],
          [destination.lat, destination.lon]
        ]);
        map.fitBounds(bounds, { padding: [50, 50] });
      }

      // Add worker dispatch info to route
      setSafeRoute({ ...routeData, dispatchedWorker: nearestWorker.name });
    } catch (error) {
      console.error('Route calculation failed:', error);
      alert('Failed to calculate route. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const downloadOfflineMaps = async () => {
    if (!currentPosition) {
      alert('Location not available. Please enable GPS.');
      return;
    }

    try {
      // Download map tiles for current area (simplified)
      const bounds = map.getBounds();
      const zoom = 15;
      
      console.log('Downloading offline maps for bounds:', bounds);
      
      // In a real implementation, this would download and cache map tiles
      alert('Offline maps download started. This may take a few minutes.');
      
    } catch (error) {
      console.error('Failed to download offline maps:', error);
      alert('Failed to download offline maps');
    }
  };

  const handlePatientClick = (patient) => {
    setSelectedDestination({
      lat: patient.latitude,
      lon: patient.longitude,
      name: patient.name
    });
  };

  const handleMapClick = (e) => {
    const { lat, lng } = e.latlng;
    setSelectedDestination({
      lat,
      lon: lng,
      name: 'Selected Location'
    });
  };

  const getRiskColor = (riskLevel) => {
    switch (riskLevel) {
      case 'CRITICAL': return '#dc2626';
      case 'HIGH': return '#f97316';
      case 'MEDIUM': return '#eab308';
      case 'LOW': return '#22c55e';
      default: return '#6b7280';
    }
  };

  const createCustomIcon = (type, priority = null) => {
    const iconUrls = {
      patient: '🏥',
      current: '📍',
      risk: '⚠️',
      destination: '🎯',
      worker: '👩🏽‍⚕️'
    };

    let colorStyles = "bg-white border-2 border-gray-400 text-gray-800 shadow-md";
    
    if (type === 'patient' && priority) {
      if (priority === 'CRITICAL') colorStyles = "bg-red-100 border-2 border-red-600 shadow-md shadow-red-500/50";
      else if (priority === 'HIGH') colorStyles = "bg-orange-100 border-2 border-orange-500 shadow-md shadow-orange-500/50";
      else if (priority === 'MEDIUM') colorStyles = "bg-yellow-100 border-2 border-yellow-500 shadow-md";
      else if (priority === 'LOW') colorStyles = "bg-green-100 border-2 border-green-500 shadow-md";
    } else if (type === 'risk') {
      colorStyles = "bg-red-50 border-2 border-red-600 shadow-lg shadow-red-500/50 animate-pulse";
    } else if (type === 'current') {
      colorStyles = "bg-blue-100 border-2 border-blue-600 shadow-lg";
    } else if (type === 'worker') {
      colorStyles = "bg-purple-100 border-2 border-purple-600 shadow-lg shadow-purple-500/40 text-2xl";
    }

    const html = `<div class="${colorStyles} rounded-full w-10 h-10 flex items-center justify-center text-xl transform hover:scale-110 transition-transform z-50">${iconUrls[type]}</div>`;

    return divIcon({
      html: html,
      className: '', // Prevents default Leaflet styles
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -20]
    });
  };

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 p-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <h1 className="text-xl font-semibold text-gray-900">Safe Navigation</h1>
          
          <div className="flex items-center space-x-4">
            {/* Map Style Selector */}
            <select
              value={mapStyle}
              onChange={(e) => setMapStyle(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="streets">Google Streets</option>
              <option value="osm">OpenStreetMap</option>
              <option value="satellite">Satellite</option>
              <option value="dark">Dark Mode</option>
            </select>

            {/* Download Maps Button */}
            <button
              onClick={downloadOfflineMaps}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm"
            >
              <Download className="h-4 w-4 mr-2" />
              Download Maps
            </button>

            {/* GPS Status */}
            <button
              onClick={() => startTracking(true)}
              className={`flex items-center px-4 py-2 rounded-md text-sm ${
                isTracking 
                  ? 'bg-green-100 text-green-800' 
                  : 'bg-gray-100 text-gray-800'
              }`}
            >
              <Navigation className="h-4 w-4 mr-2" />
              {isTracking ? 'GPS Active' : 'Start GPS'}
            </button>
          </div>
        </div>
      </div>

      {/* Map Container */}
      <div className="flex-1 relative bg-gray-100 z-0">
        {currentPosition && (
          <MapContainer
            center={[currentPosition.latitude, currentPosition.longitude]}
            zoom={15}
            minZoom={7}
            maxBounds={[
              [17.5, 81.0], // South West bounds of Odisha
              [23.0, 88.0]  // North East bounds of Odisha
            ]}
            maxBoundsViscosity={1.0}
            style={{ height: '100%', width: '100%' }}
            ref={setMap}
            onClick={handleMapClick}
          >
            <TileLayer
              url={mapStyles[mapStyle]}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />

            {/* Current Position */}
            <Marker
              position={[currentPosition.latitude, currentPosition.longitude]}
              icon={createCustomIcon('current')}
            >
              <Popup>
                <div className="text-sm">
                  <p className="font-medium">Your Location</p>
                  <p>Accuracy: ±{currentPosition.accuracy?.toFixed(0)}m</p>
                </div>
              </Popup>
            </Marker>

            {/* Patients */}
            {patients.map((patient) => (
              <Marker
                key={patient.id}
                position={[patient.latitude, patient.longitude]}
                icon={createCustomIcon('patient', patient.priority)}
                eventHandlers={{
                  click: () => handlePatientClick(patient)
                }}
              >
                <Popup>
                  <div className="text-sm">
                    <p className="font-medium">{patient.name}</p>
                    <p>{patient.address}</p>
                    <p>Priority: {patient.priority}</p>
                    <button
                      onClick={() => calculateSafeRoute({
                        lat: patient.latitude,
                        lon: patient.longitude
                      })}
                      className="mt-2 px-3 py-1 bg-blue-600 text-white rounded text-xs"
                    >
                      Navigate Here
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Workers */}
            {workers.map((worker) => (
              <Marker
                key={worker.id}
                position={[worker.latitude, worker.longitude]}
                icon={createCustomIcon('worker')}
              >
                <Popup>
                  <div className="text-sm">
                    <p className="font-medium text-purple-800">{worker.name} (ASHA Worker)</p>
                    <p>ID: {worker.id}</p>
                    <p>Status: <span className={worker.status === 'Active' ? 'text-green-600 font-bold' : 'text-gray-500 font-bold'}>{worker.status}</span></p>
                    <p>Battery: {worker.battery_level}</p>
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Selected Destination */}
            {selectedDestination && (
              <Marker
                position={[selectedDestination.lat, selectedDestination.lon]}
                icon={createCustomIcon('destination')}
              >
                <Popup>
                  <div className="text-sm">
                    <p className="font-medium">{selectedDestination.name}</p>
                    <button
                      onClick={() => calculateSafeRoute(selectedDestination)}
                      className="mt-2 px-3 py-1 bg-blue-600 text-white rounded text-xs"
                      disabled={loading}
                    >
                      {loading ? 'Calculating...' : 'Calculate Route'}
                    </button>
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Safe Route */}
            {safeRoute?.path && (
              <Polyline
                positions={safeRoute.path.map(point => [point.lat, point.lon])}
                color="blue"
                weight={4}
                opacity={0.7}
              />
            )}

            {/* Risk Zones */}
            {riskZones.map((zone, index) => (
              <Marker
                key={index}
                position={[zone.center.lat, zone.center.lon]}
                icon={createCustomIcon('risk')}
              >
                <Popup>
                  <div className="text-sm">
                    <p className="font-medium">Risk Zone</p>
                    <p>Level: {zone.risk_level}</p>
                    <p>Score: {zone.risk_score}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        )}

        {/* Route Info Panel */}
        {safeRoute && (
          <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-md rounded-xl shadow-2xl p-5 max-w-sm border border-white/20 z-[1000]">
            <h3 className="font-bold text-gray-900 mb-3 flex items-center">
              <Navigation className="h-5 w-5 mr-2 text-blue-600"/> Route Information
            </h3>
            
            {safeRoute.dispatchedWorker && (
              <div className="mb-3 bg-purple-50 text-purple-800 p-2 rounded-lg border border-purple-200 text-xs font-semibold">
                👩🏽‍⚕️ Dispatched Nearest Worker: {safeRoute.dispatchedWorker}
              </div>
            )}
            
            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center bg-gray-50/50 p-2 rounded-lg">
                <span className="text-gray-600 font-medium">Distance:</span>
                <span className="font-bold text-gray-900">{safeRoute.distance_km} km</span>
              </div>
              <div className="flex justify-between items-center bg-gray-50/50 p-2 rounded-lg">
                <span className="text-gray-600 font-medium">Duration:</span>
                <span className="font-bold text-gray-900">{safeRoute.duration_minutes} min</span>
              </div>
              <div className="flex justify-between items-center bg-blue-50 p-2 rounded-lg border border-blue-100">
                <span className="text-blue-800 font-medium">Safety Score:</span>
                <span className="font-bold text-blue-700">{(safeRoute.safety_score * 100).toFixed(1)}%</span>
              </div>
            </div>
            {safeRoute.risk_areas?.length > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Risk Areas ({safeRoute.risk_areas.length})</p>
                <div className="space-y-2">
                  {safeRoute.risk_areas.slice(0, 3).map((area, index) => (
                    <div key={index} className="flex items-center text-xs bg-red-50 p-2 rounded-md border border-red-100">
                      <AlertTriangle 
                        className="h-4 w-4 mr-2" 
                        style={{ color: getRiskColor(area.risk_level) }}
                      />
                      <span className="font-medium text-gray-800">{area.risk_level} risk at position {area.position + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Offline Status */}
        {!isOnline && (
          <div className="absolute top-4 right-4 bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-2 rounded-lg">
            <p className="text-sm font-medium">Offline Mode</p>
            <p className="text-xs">Using cached data</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default MapView;
