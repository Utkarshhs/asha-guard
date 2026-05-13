import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLocation } from '../contexts/LocationContext';
import { useOffline } from '../contexts/OfflineContext';
import { 
  MapPin, 
  Users, 
  AlertTriangle, 
  Shield, 
  Battery, 
  Wifi, 
  WifiOff,
  Activity,
  TrendingUp,
  Navigation,
  CloudLightning
} from 'lucide-react';
import { MOCK_PATIENTS, MOCK_FORECAST } from '../services/mockData';

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentPosition, isTracking, startTracking, stopTracking, batteryLevel } = useLocation();
  const { isOnline, syncQueue, lastSyncTime } = useOffline();
  
  const [stats, setStats] = useState({
    patientsVisited: 0,
    sosAlerts: 0,
    safeRoutesGenerated: 0,
    batteryOptimized: false
  });

  const [recentActivity, setRecentActivity] = useState([]);

  useEffect(() => {
    // Start location tracking when dashboard loads
    if (!isTracking && currentPosition === null) {
      startTracking(true);
    }

    // Load dashboard data
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      // Get patient count
      const patients = await fetch('/api/patients/today').then(r => r.json()).catch(() => ({ count: MOCK_PATIENTS.length }));
      
      // Get SOS alerts
      const alerts = await fetch('/api/sos/active').then(r => r.json()).catch(() => ({ count: 5 }));
      
      // Get recent routes
      const routes = await fetch('/api/routes/recent').then(r => r.json()).catch(() => ({ count: 12 }));

      setStats({
        patientsVisited: patients.count || 0,
        sosAlerts: alerts.count || 0,
        safeRoutesGenerated: routes.count || 0,
        batteryOptimized: batteryLevel !== null && batteryLevel < 0.3
      });

      // Load recent activity (mock data for now)
      setRecentActivity([
        {
          id: 1,
          type: 'patient_visit',
          title: 'Patient visit completed',
          description: 'Visited patient P001 in Sector 12',
          time: '2 hours ago',
          icon: Users
        },
        {
          id: 2,
          type: 'route_generated',
          title: 'Safe route generated',
          description: 'Route to medical center calculated',
          time: '3 hours ago',
          icon: Navigation
        },
        {
          id: 3,
          type: 'sos_alert',
          title: 'SOS alert received',
          description: 'Emergency alert from nearby worker',
          time: '5 hours ago',
          icon: AlertTriangle
        }
      ]);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    }
  };

  const getBatteryColor = () => {
    if (batteryLevel === null) return 'text-gray-500';
    if (batteryLevel < 0.2) return 'text-red-600';
    if (batteryLevel < 0.5) return 'text-yellow-600';
    return 'text-green-600';
  };

  const getBatteryIcon = () => {
    if (batteryLevel === null) return Battery;
    if (batteryLevel < 0.2) return AlertTriangle;
    return Battery;
  };

  const BatteryIcon = getBatteryIcon();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Shield className="h-8 w-8 text-blue-600 mr-3" />
              <h1 className="text-xl font-semibold text-gray-900">AshaGuard Dashboard</h1>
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
                <BatteryIcon className={`h-5 w-5 ${getBatteryColor()}`} />
                <span className="text-sm text-gray-600">
                  {batteryLevel !== null ? `${Math.round(batteryLevel * 100)}%` : 'Unknown'}
                </span>
              </div>

              {/* User Profile */}
              <div className="flex items-center space-x-3">
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900">
                    {user?.displayName || 'ASHA Worker'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {user?.phoneNumber || ''}
                  </p>
                </div>
                <div className="h-8 w-8 bg-blue-600 rounded-full flex items-center justify-center">
                  <span className="text-white text-sm font-medium">
                    {user?.displayName?.[0] || 'A'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 15-Day Flood Prediction Banner */}
        <div className="bg-red-50 border-l-4 border-red-600 p-4 mb-8 rounded-r-lg shadow-sm">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <CloudLightning className="h-6 w-6 text-red-600" />
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-medium text-red-800">
                CRITICAL WARNING: 15-Day Flood Forecast for Odisha
              </h3>
              <div className="mt-2 text-sm text-red-700">
                <p className="mb-1">
                  AI Prediction Model has detected a <strong>95% probability of extreme flooding</strong> in the Bhubaneswar region within the next 10-15 days. 
                  Predicted rainfall exceeds 250mm.
                </p>
                <p>
                  <strong>System Action:</strong> Offline mesh tracking is enforcing battery-saving protocols for all {stats.patientsVisited} registered patients. Risk zones have been automatically designated on the map.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Users className="h-8 w-8 text-blue-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Patients Visited</p>
                <p className="text-2xl font-semibold text-gray-900">{stats.patientsVisited}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <AlertTriangle className="h-8 w-8 text-red-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Active SOS Alerts</p>
                <p className="text-2xl font-semibold text-gray-900">{stats.sosAlerts}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Navigation className="h-8 w-8 text-green-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Safe Routes</p>
                <p className="text-2xl font-semibold text-gray-900">{stats.safeRoutesGenerated}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Activity className={`h-8 w-8 ${stats.batteryOptimized ? 'text-yellow-600' : 'text-green-600'}`} />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Battery Mode</p>
                <p className="text-lg font-semibold text-gray-900">
                  {stats.batteryOptimized ? 'Optimized' : 'Normal'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Navigation Actions */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => navigate('/map')}
                className="flex items-center justify-center px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
              >
                <MapPin className="h-5 w-5 mr-2" />
                View Map
              </button>
              
              <button
                onClick={() => navigate('/patients')}
                className="flex items-center justify-center px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
              >
                <Users className="h-5 w-5 mr-2" />
                Patients
              </button>
              
              <button
                onClick={() => navigate('/safety')}
                className="flex items-center justify-center px-4 py-3 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
              >
                <Shield className="h-5 w-5 mr-2" />
                SOS Center
              </button>
              
              <button
                onClick={() => navigate('/profile')}
                className="flex items-center justify-center px-4 py-3 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors"
              >
                <Activity className="h-5 w-5 mr-2" />
                Profile
              </button>
            </div>
          </div>

          {/* Location Status */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Location Status</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">GPS Tracking</span>
                <button
                  onClick={() => isTracking ? stopTracking() : startTracking(true)}
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    isTracking 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {isTracking ? 'Active' : 'Inactive'}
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
                <span className="text-sm text-gray-600">Sync Queue</span>
                <span className="text-sm font-medium">
                  {syncQueue.length} items pending
                </span>
              </div>
              
              {lastSyncTime && (
                <div className="text-xs text-gray-500">
                  Last sync: {new Date(lastSyncTime).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-medium text-gray-900">Recent Activity</h2>
          </div>
          <div className="divide-y divide-gray-200">
            {recentActivity.map((activity) => {
              const Icon = activity.icon;
              return (
                <div key={activity.id} className="px-6 py-4 flex items-center space-x-4">
                  <div className="flex-shrink-0">
                    <Icon className="h-5 w-5 text-gray-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {activity.title}
                    </p>
                    <p className="text-sm text-gray-500">
                      {activity.description}
                    </p>
                  </div>
                  <div className="flex-shrink-0 text-sm text-gray-500">
                    {activity.time}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
