import React, { createContext, useContext, useReducer, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

// Initial state
const initialState = {
  currentPosition: null,
  watchId: null,
  locationError: null,
  isTracking: false,
  locationHistory: [],
  accuracy: null,
  heading: null,
  speed: null,
  lastUpdate: null
};

// Action types
const LOCATION_ACTIONS = {
  SET_POSITION: 'SET_POSITION',
  SET_ERROR: 'SET_ERROR',
  START_TRACKING: 'START_TRACKING',
  STOP_TRACKING: 'STOP_TRACKING',
  CLEAR_ERROR: 'CLEAR_ERROR',
  UPDATE_LOCATION_HISTORY: 'UPDATE_LOCATION_HISTORY'
};

// Reducer
const locationReducer = (state, action) => {
  switch (action.type) {
    case LOCATION_ACTIONS.SET_POSITION:
      return {
        ...state,
        currentPosition: action.payload.position,
        accuracy: action.payload.accuracy,
        heading: action.payload.heading,
        speed: action.payload.speed,
        lastUpdate: action.payload.timestamp,
        locationError: null
      };
    case LOCATION_ACTIONS.SET_ERROR:
      return {
        ...state,
        locationError: action.payload,
        currentPosition: null
      };
    case LOCATION_ACTIONS.START_TRACKING:
      return {
        ...state,
        isTracking: true,
        watchId: action.payload
      };
    case LOCATION_ACTIONS.STOP_TRACKING:
      return {
        ...state,
        isTracking: false,
        watchId: null
      };
    case LOCATION_ACTIONS.CLEAR_ERROR:
      return {
        ...state,
        locationError: null
      };
    case LOCATION_ACTIONS.UPDATE_LOCATION_HISTORY:
      return {
        ...state,
        locationHistory: [...state.locationHistory, action.payload].slice(-100) // Keep last 100 points
      };
    default:
      return state;
  }
};

// Create context
const LocationContext = createContext();

// Location options for high accuracy
const HIGH_ACCURACY_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0
};

// Battery-saving options
const BATTERY_SAVING_OPTIONS = {
  enableHighAccuracy: false,
  timeout: 15000,
  maximumAge: 60000 // 1 minute
};

// Provider component
export const LocationProvider = ({ children }) => {
  const [state, dispatch] = useReducer(locationReducer, initialState);
  const [batteryLevel, setBatteryLevel] = useState(null);
  const [isCharging, setIsCharging] = useState(null);

  // Monitor battery status
  useEffect(() => {
    const monitorBattery = async () => {
      if ('getBattery' in navigator) {
        try {
          const battery = await navigator.getBattery();
          
          setBatteryLevel(battery.level);
          setIsCharging(battery.charging);
          
          const handleLevelChange = () => setBatteryLevel(battery.level);
          const handleChargingChange = () => setIsCharging(battery.charging);
          
          battery.addEventListener('levelchange', handleLevelChange);
          battery.addEventListener('chargingchange', handleChargingChange);
          
          return () => {
            battery.removeEventListener('levelchange', handleLevelChange);
            battery.removeEventListener('chargingchange', handleChargingChange);
          };
        } catch (error) {
          console.warn('Battery API not available:', error);
        }
      }
    };

    monitorBattery();
  }, []);

  // Get current position once
  const getCurrentPosition = (options = HIGH_ACCURACY_OPTIONS) => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        const error = new Error('Geolocation is not supported by this browser');
        dispatch({ type: LOCATION_ACTIONS.SET_ERROR, payload: error.message });
        reject(error);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const positionData = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude,
            altitudeAccuracy: position.coords.altitudeAccuracy,
            heading: position.coords.heading,
            speed: position.coords.speed
          };

          const timestamp = new Date().toISOString();

          dispatch({
            type: LOCATION_ACTIONS.SET_POSITION,
            payload: {
              position: positionData,
              accuracy: position.coords.accuracy,
              heading: position.coords.heading,
              speed: position.coords.speed,
              timestamp
            }
          });

          dispatch({
            type: LOCATION_ACTIONS.UPDATE_LOCATION_HISTORY,
            payload: {
              ...positionData,
              timestamp
            }
          });

          resolve(positionData);
        },
        (error) => {
          const errorMessage = getLocationErrorMessage(error);
          dispatch({ type: LOCATION_ACTIONS.SET_ERROR, payload: errorMessage });
          toast.error(errorMessage);
          reject(new Error(errorMessage));
        },
        options
      );
    });
  };

  // Start continuous location tracking
  const startTracking = (highAccuracy = true) => {
    if (!navigator.geolocation) {
      const error = 'Geolocation is not supported by this browser';
      dispatch({ type: LOCATION_ACTIONS.SET_ERROR, payload: error });
      toast.error(error);
      return;
    }

    if (state.watchId) {
      console.log('Location tracking already active');
      return;
    }

    const options = highAccuracy ? HIGH_ACCURACY_OPTIONS : BATTERY_SAVING_OPTIONS;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const positionData = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          altitude: position.coords.altitude,
          altitudeAccuracy: position.coords.altitudeAccuracy,
          heading: position.coords.heading,
          speed: position.coords.speed
        };

        const timestamp = new Date().toISOString();

        dispatch({
          type: LOCATION_ACTIONS.SET_POSITION,
          payload: {
            position: positionData,
            accuracy: position.coords.accuracy,
            heading: position.coords.heading,
            speed: position.coords.speed,
            timestamp
          }
        });

        dispatch({
          type: LOCATION_ACTIONS.UPDATE_LOCATION_HISTORY,
          payload: {
            ...positionData,
            timestamp
          }
        });

        // Queue location update for sync if offline
        if (!navigator.onLine) {
          queueLocationUpdate(positionData, timestamp);
        }
      },
      (error) => {
        const errorMessage = getLocationErrorMessage(error);
        dispatch({ type: LOCATION_ACTIONS.SET_ERROR, payload: errorMessage });
        
        // Don't show toast for every tracking error, just log it
        console.error('Location tracking error:', errorMessage);
      },
      options
    );

    dispatch({ type: LOCATION_ACTIONS.START_TRACKING, payload: watchId });
    console.log('📍 Location tracking started');
    
    if (highAccuracy) {
      toast.success('High-accuracy GPS tracking enabled');
    } else {
      toast.success('Battery-saving GPS tracking enabled');
    }
  };

  // Stop location tracking
  const stopTracking = () => {
    if (state.watchId) {
      navigator.geolocation.clearWatch(state.watchId);
      dispatch({ type: LOCATION_ACTIONS.STOP_TRACKING });
      console.log('🛑 Location tracking stopped');
      toast.success('Location tracking stopped');
    }
  };

  // Queue location update for offline sync
  const queueLocationUpdate = async (positionData, timestamp) => {
    try {
      // Import dynamically to avoid circular dependency
      const { useOffline } = await import('./OfflineContext');
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const { addToSyncQueue } = useOffline();
      
      await addToSyncQueue({
        endpoint: '/api/location/update',
        method: 'POST',
        data: {
          location: positionData,
          timestamp,
          batteryLevel,
          isCharging
        },
        type: 'location_update'
      });
    } catch (error) {
      console.error('Failed to queue location update:', error);
    }
  };

  // Get location error message
  const getLocationErrorMessage = (error) => {
    switch (error.code) {
      case error.PERMISSION_DENIED:
        return 'Location access denied. Please enable location permissions.';
      case error.POSITION_UNAVAILABLE:
        return 'Location information is unavailable.';
      case error.TIMEOUT:
        return 'Location request timed out.';
      default:
        return 'An unknown error occurred while retrieving location.';
    }
  };

  // Clear location error
  const clearError = () => {
    dispatch({ type: LOCATION_ACTIONS.CLEAR_ERROR });
  };

  // Calculate distance between two points
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  // Get optimal tracking settings based on battery level
  const getOptimalTrackingSettings = () => {
    if (batteryLevel === null) {
      return { highAccuracy: true, interval: 1000 };
    }

    if (batteryLevel < 0.2) {
      // Critical battery - use battery-saving mode
      return { highAccuracy: false, interval: 30000 };
    } else if (batteryLevel < 0.5) {
      // Medium battery - moderate tracking
      return { highAccuracy: true, interval: 5000 };
    } else {
      // Good battery - high accuracy tracking
      return { highAccuracy: true, interval: 1000 };
    }
  };

  // Auto-adjust tracking based on battery level
  useEffect(() => {
    if (state.isTracking && batteryLevel !== null) {
      const settings = getOptimalTrackingSettings();
      
      // Restart tracking with optimal settings if battery level changed significantly
      if (batteryLevel < 0.2 && state.watchId) {
        stopTracking();
        setTimeout(() => startTracking(settings.highAccuracy), 1000);
      }
    }
  }, [batteryLevel, state.isTracking]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (state.watchId) {
        navigator.geolocation.clearWatch(state.watchId);
      }
    };
  }, [state.watchId]);

  const value = {
    ...state,
    batteryLevel,
    isCharging,
    getCurrentPosition,
    startTracking,
    stopTracking,
    clearError,
    calculateDistance,
    getOptimalTrackingSettings
  };

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
};

// Hook to use location context
export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
};

export default LocationContext;
