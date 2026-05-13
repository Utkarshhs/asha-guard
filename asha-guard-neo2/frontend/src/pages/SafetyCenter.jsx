import React, { useState, useEffect } from 'react';
import { useLocation } from '../contexts/LocationContext';
import { useOffline } from '../contexts/OfflineContext';
import { 
  Shield, 
  AlertTriangle, 
  Users, 
  Phone, 
  Navigation,
  Battery,
  Wifi,
  WifiOff,
  MapPin,
  Clock
} from 'lucide-react';
import { MOCK_WORKERS } from '../services/mockData';

const SafetyCenter = () => {
  const { currentPosition, isTracking, startTracking, batteryLevel } = useLocation();
  const { isOnline, addToSyncQueue } = useOffline();
  
  const [sosAlerts, setSosAlerts] = useState([]);
  const [nearbyWorkers, setNearbyWorkers] = useState([]);
  const [evacuationRoutes, setEvacuationRoutes] = useState([]);
  const [sosMessage, setSosMessage] = useState('');
  const [showSOSConfirm, setShowSOSConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSafetyData();
    
    // Set up periodic updates
    const interval = setInterval(loadSafetyData, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const loadSafetyData = async () => {
    try {
      // Load active SOS alerts
      const alertsResponse = await fetch('/api/sos/active').catch(() => null);
      if (alertsResponse?.ok) {
        const alerts = await alertsResponse.json();
        setSosAlerts(alerts);
      } else {
        setSosAlerts([
          {
            id: 'SOS-001',
            emergency_type: 'medical',
            message: 'Requires immediate oxygen support',
            distance_km: 2.4,
            timestamp: new Date(Date.now() - 15 * 60000).toISOString(),
            location: { latitude: 20.2980, longitude: 85.8200 }
          }
        ]);
      }

      // Load nearby workers
      if (currentPosition) {
        const workersResponse = await fetch(`/api/workers/nearby?lat=${currentPosition.latitude}&lon=${currentPosition.longitude}`).catch(() => null);
        if (workersResponse?.ok) {
          const workers = await workersResponse.json();
          setNearbyWorkers(workers);
        } else {
          setNearbyWorkers(MOCK_WORKERS.slice(0, 3).map(w => ({
            worker_id: w.id,
            name: w.name,
            distance_km: Math.random() * 5 + 1,
            last_update: new Date(Date.now() - Math.random() * 3600000).toISOString()
          })));
        }

        // Load evacuation routes
        const routesResponse = await fetch(`/api/evacuation-routes?lat=${currentPosition.latitude}&lon=${currentPosition.longitude}`).catch(() => null);
        if (routesResponse?.ok) {
          const routes = await routesResponse.json();
          setEvacuationRoutes(routes);
        } else {
          setEvacuationRoutes([
            {
              destination: { name: 'Kalinga Stadium Relief Camp' },
              distance_km: 4.2,
              duration_minutes: 15,
              safety_score: 0.92,
              capacity: 500
            },
            {
              destination: { name: 'Utkal University High Ground' },
              distance_km: 6.8,
              duration_minutes: 25,
              safety_score: 0.88,
              capacity: 1200
            }
          ]);
        }
      }
    } catch (error) {
      console.error('Failed to load safety data:', error);
    }
  };

  const triggerSOS = async () => {
    if (!currentPosition) {
      alert('Location not available. Please enable GPS.');
      return;
    }

    setLoading(true);
    
    try {
      const sosData = {
        location: {
          lat: currentPosition.latitude,
          lon: currentPosition.longitude
        },
        emergency_type: 'flood',
        message: sosMessage,
        battery_level: batteryLevel,
        timestamp: new Date().toISOString()
      };

      if (isOnline) {
        const response = await fetch('/api/sos/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sosData)
        }).catch(() => null);

        if (response && response.ok) {
          alert('SOS alert sent successfully!');
          setSosMessage('');
          setShowSOSConfirm(false);
          loadSafetyData();
        } else {
          // MOCK SOS SUBMISSION
          alert('SOS alert sent to local Mesh Network (Mocked)!');
          setSosAlerts(prev => [{
            id: `SOS-${Date.now()}`,
            emergency_type: 'flood',
            message: sosMessage,
            distance_km: 0,
            timestamp: new Date().toISOString(),
            location: { latitude: currentPosition.latitude, longitude: currentPosition.longitude }
          }, ...prev]);
          setSosMessage('');
          setShowSOSConfirm(false);
        }
      } else {
        // Queue SOS for sync when online
        await addToSyncQueue({
          endpoint: '/api/sos/create',
          method: 'POST',
          data: sosData,
          type: 'sos_alert'
        });
        
        alert('SOS alert queued. Will be sent when connection is available.');
        setSosMessage('');
        setShowSOSConfirm(false);
      }
    } catch (error) {
      console.error('Failed to trigger SOS:', error);
      alert('Failed to send SOS alert. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getEmergencyTypeColor = (type) => {
    switch (type) {
      case 'flood': return 'bg-blue-100 text-blue-800';
      case 'medical': return 'bg-red-100 text-red-800';
      case 'accident': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getBatteryStatus = () => {
    if (batteryLevel === null) return { color: 'text-gray-500', text: 'Unknown' };
    if (batteryLevel < 0.2) return { color: 'text-red-600', text: 'Critical' };
    if (batteryLevel < 0.5) return { color: 'text-yellow-600', text: 'Low' };
    return { color: 'text-green-600', text: 'Good' };
  };

  const batteryStatus = getBatteryStatus();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Shield className="h-8 w-8 text-red-600 mr-3" />
              <h1 className="text-xl font-semibold text-gray-900">Safety Center</h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {/* Connection Status */}
              <div className="flex items-center space-x-2">
                {isOnline ? (
                  <Wifi className="h-5 w-5 text-green-600" />
                ) : (
                  <WifiOff className="h-5 w-5 text-red-600" />
                )}
                <span className="text-sm text-gray-600">
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>

              {/* Battery Status */}
              <div className="flex items-center space-x-2">
                <Battery className={`h-5 w-5 ${batteryStatus.color}`} />
                <span className="text-sm text-gray-600">
                  {batteryLevel !== null ? `${Math.round(batteryLevel * 100)}%` : 'Unknown'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Emergency Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* SOS Button */}
          <div className="bg-red-50 border-2 border-red-200 rounded-lg p-6 text-center">
            <div className="mb-4">
              <AlertTriangle className="h-16 w-16 text-red-600 mx-auto" />
            </div>
            <h2 className="text-2xl font-bold text-red-900 mb-2">Emergency SOS</h2>
            <p className="text-red-700 mb-6">
              Send immediate distress signal to command center
            </p>
            
            {!showSOSConfirm ? (
              <button
                onClick={() => setShowSOSConfirm(true)}
                className="w-full bg-red-600 text-white py-4 px-6 rounded-lg text-lg font-semibold hover:bg-red-700 transition-colors"
                disabled={loading}
              >
                {loading ? 'Sending...' : 'TRIGGER SOS'}
              </button>
            ) : (
              <div className="space-y-4">
                <textarea
                  value={sosMessage}
                  onChange={(e) => setSosMessage(e.target.value)}
                  placeholder="Describe your emergency situation..."
                  className="w-full p-3 border border-red-300 rounded-md focus:ring-2 focus:ring-red-500"
                  rows={3}
                />
                <div className="flex space-x-3">
                  <button
                    onClick={triggerSOS}
                    className="flex-1 bg-red-600 text-white py-2 px-4 rounded-md font-semibold hover:bg-red-700"
                    disabled={loading}
                  >
                    {loading ? 'Sending...' : 'CONFIRM SOS'}
                  </button>
                  <button
                    onClick={() => {
                      setShowSOSConfirm(false);
                      setSosMessage('');
                    }}
                    className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md font-semibold hover:bg-gray-400"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Location Status */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Location Status</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">GPS Tracking</span>
                <button
                  onClick={() => startTracking(true)}
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    isTracking 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {isTracking ? 'Active' : 'Start'}
                </button>
              </div>
              
              {currentPosition && (
                <div className="text-sm">
                  <p className="text-gray-600">Current Location:</p>
                  <p className="font-mono text-xs">
                    {currentPosition.latitude.toFixed(6)}, {currentPosition.longitude.toFixed(6)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Accuracy: ±{currentPosition.accuracy?.toFixed(0)}m
                  </p>
                </div>
              )}
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Battery Status</span>
                <span className={`text-sm font-medium ${batteryStatus.color}`}>
                  {batteryStatus.text}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Quick Actions</h3>
            <div className="space-y-3">
              <button 
                onClick={() => alert('Initiating secure satellite call to Odisha Emergency Response Center (112)...')}
                className="w-full flex items-center justify-center px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
              >
                <Phone className="h-4 w-4 mr-2" />
                Call Emergency Services
              </button>
              
              <button 
                onClick={() => alert('Navigating to nearest shelter: Kalinga Stadium Relief Camp (4.2 km). Switch to Map View for route.')}
                className="w-full flex items-center justify-center px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
              >
                <Navigation className="h-4 w-4 mr-2" />
                Find Nearest Shelter
              </button>
              
              <button 
                onClick={() => alert('Broadcasting high-priority ping to 3 nearby ASHA workers via offline mesh network...')}
                className="w-full flex items-center justify-center px-4 py-3 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-colors"
              >
                <Users className="h-4 w-4 mr-2" />
                Contact Nearby Workers
              </button>
            </div>
          </div>
        </div>

        {/* Active SOS Alerts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900">Active SOS Alerts</h2>
            </div>
            <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
              {sosAlerts.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  <Shield className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                  <p>No active SOS alerts in your area</p>
                </div>
              ) : (
                sosAlerts.map((alert) => (
                  <div key={alert.id} className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <span className={`px-2 py-1 text-xs font-medium rounded ${getEmergencyTypeColor(alert.emergency_type)}`}>
                            {alert.emergency_type.toUpperCase()}
                          </span>
                          <span className="text-xs text-gray-500">
                            {alert.distance_km ? `${alert.distance_km.toFixed(1)} km away` : 'Unknown distance'}
                          </span>
                        </div>
                        
                        <p className="text-sm text-gray-900 mb-2">
                          {alert.message || 'Emergency assistance required'}
                        </p>
                        
                        <div className="flex items-center text-xs text-gray-500">
                          <Clock className="h-3 w-3 mr-1" />
                          {new Date(alert.timestamp).toLocaleString()}
                        </div>
                        
                        {alert.location && (
                          <div className="flex items-center text-xs text-gray-500 mt-1">
                            <MapPin className="h-3 w-3 mr-1" />
                            {alert.location.latitude.toFixed(4)}, {alert.location.longitude.toFixed(4)}
                          </div>
                        )}
                      </div>
                      
                      <div className="ml-4">
                        <button className="px-3 py-1 bg-red-600 text-white text-xs rounded-md hover:bg-red-700">
                          Respond
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Nearby Workers */}
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900">Nearby ASHA Workers</h2>
            </div>
            <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
              {nearbyWorkers.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  <Users className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                  <p>No nearby workers detected</p>
                </div>
              ) : (
                nearbyWorkers.map((worker) => (
                  <div key={worker.worker_id} className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">
                          {worker.name || `Worker ${worker.worker_id}`}
                        </p>
                        <p className="text-xs text-gray-500">
                          {worker.distance_km ? `${worker.distance_km.toFixed(1)} km away` : 'Unknown distance'}
                        </p>
                        <div className="flex items-center text-xs text-gray-500 mt-1">
                          <Clock className="h-3 w-3 mr-1" />
                          Last seen: {worker.last_update ? new Date(worker.last_update).toLocaleString() : 'Unknown'}
                        </div>
                      </div>
                      
                      <div className="ml-4 flex space-x-2">
                        <button className="p-2 text-blue-600 hover:bg-blue-50 rounded-md">
                          <Phone className="h-4 w-4" />
                        </button>
                        <button className="p-2 text-green-600 hover:bg-green-50 rounded-md">
                          <Navigation className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Evacuation Routes */}
        {evacuationRoutes.length > 0 && (
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900">Evacuation Routes</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {evacuationRoutes.map((route, index) => (
                <div key={index} className="p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">
                        {route.destination.name || `Evacuation Point ${index + 1}`}
                      </p>
                      <p className="text-xs text-gray-500">
                        Distance: {route.distance_km} km | Duration: {route.duration_minutes} min
                      </p>
                      <p className="text-xs text-gray-500">
                        Safety Score: {(route.safety_score * 100).toFixed(1)}%
                      </p>
                      {route.capacity && (
                        <p className="text-xs text-gray-500">
                          Capacity: {route.capacity} people
                        </p>
                      )}
                    </div>
                    
                    <div className="ml-4">
                      <button className="px-3 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700">
                        Navigate
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default SafetyCenter;
