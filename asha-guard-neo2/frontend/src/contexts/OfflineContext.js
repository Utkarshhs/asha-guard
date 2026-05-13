import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { openDB } from 'idb';
import toast from 'react-hot-toast';

// Database configuration
const DB_NAME = 'AshaGuardDB';
const DB_VERSION = 1;
const STORES = {
  patients: 'patients',
  syncQueue: 'syncQueue',
  cachedRoutes: 'cachedRoutes',
  offlineData: 'offlineData',
  medicalInventory: 'medicalInventory'
};

// Initial state
const initialState = {
  isOnline: navigator.onLine,
  isIndexedDBSupported: 'indexedDB' in window,
  syncQueue: [],
  lastSyncTime: null,
  offlineMode: false,
  cachedData: {
    patients: [],
    routes: [],
    medicalInventory: []
  }
};

// Action types
const OFFLINE_ACTIONS = {
  SET_ONLINE_STATUS: 'SET_ONLINE_STATUS',
  SET_OFFLINE_MODE: 'SET_OFFLINE_MODE',
  ADD_TO_SYNC_QUEUE: 'ADD_TO_SYNC_QUEUE',
  REMOVE_FROM_SYNC_QUEUE: 'REMOVE_FROM_SYNC_QUEUE',
  SET_SYNC_QUEUE: 'SET_SYNC_QUEUE',
  SET_LAST_SYNC_TIME: 'SET_LAST_SYNC_TIME',
  SET_CACHED_DATA: 'SET_CACHED_DATA',
  UPDATE_CACHED_DATA: 'UPDATE_CACHED_DATA'
};

// Reducer
const offlineReducer = (state, action) => {
  switch (action.type) {
    case OFFLINE_ACTIONS.SET_ONLINE_STATUS:
      return {
        ...state,
        isOnline: action.payload,
        offlineMode: !action.payload
      };
    case OFFLINE_ACTIONS.SET_OFFLINE_MODE:
      return {
        ...state,
        offlineMode: action.payload
      };
    case OFFLINE_ACTIONS.ADD_TO_SYNC_QUEUE:
      return {
        ...state,
        syncQueue: [...state.syncQueue, action.payload]
      };
    case OFFLINE_ACTIONS.REMOVE_FROM_SYNC_QUEUE:
      return {
        ...state,
        syncQueue: state.syncQueue.filter(item => item.id !== action.payload)
      };
    case OFFLINE_ACTIONS.SET_SYNC_QUEUE:
      return {
        ...state,
        syncQueue: action.payload
      };
    case OFFLINE_ACTIONS.SET_LAST_SYNC_TIME:
      return {
        ...state,
        lastSyncTime: action.payload
      };
    case OFFLINE_ACTIONS.SET_CACHED_DATA:
      return {
        ...state,
        cachedData: {
          ...state.cachedData,
          ...action.payload
        }
      };
    case OFFLINE_ACTIONS.UPDATE_CACHED_DATA:
      return {
        ...state,
        cachedData: {
          ...state.cachedData,
          [action.payload.store]: action.payload.data
        }
      };
    default:
      return state;
  }
};

// Create context
const OfflineContext = createContext();

// IndexedDB helper
const initDB = async () => {
  try {
    const db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Create object stores
        if (!db.objectStoreNames.contains(STORES.patients)) {
          db.createObjectStore(STORES.patients, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.syncQueue)) {
          db.createObjectStore(STORES.syncQueue, { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(STORES.cachedRoutes)) {
          db.createObjectStore(STORES.cachedRoutes, { keyPath: 'routeId' });
        }
        if (!db.objectStoreNames.contains(STORES.offlineData)) {
          db.createObjectStore(STORES.offlineData, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORES.medicalInventory)) {
          db.createObjectStore(STORES.medicalInventory, { keyPath: 'itemName' });
        }
      },
    });
    return db;
  } catch (error) {
    console.error('Failed to initialize IndexedDB:', error);
    throw error;
  }
};

// Provider component
export const OfflineProvider = ({ children }) => {
  const [state, dispatch] = useReducer(offlineReducer, initialState);
  const [db, setDb] = React.useState(null);

  // Initialize IndexedDB
  useEffect(() => {
    const initializeDB = async () => {
      try {
        const database = await initDB();
        setDb(database);
        
        // Load cached data
        await loadCachedData(database);
        
        // Load sync queue
        await loadSyncQueue(database);
        
        console.log('✅ IndexedDB initialized successfully');
      } catch (error) {
        console.error('❌ Failed to initialize IndexedDB:', error);
        toast.error('Failed to initialize offline storage');
      }
    };

    if (state.isIndexedDBSupported) {
      initializeDB();
    }
  }, []);

  // Monitor online/offline status
  useEffect(() => {
    const handleOnline = () => {
      dispatch({ type: OFFLINE_ACTIONS.SET_ONLINE_STATUS, payload: true });
      toast.success('Connection restored');
      
      // Attempt to sync queued data
      if (state.syncQueue.length > 0) {
        syncQueuedData();
      }
    };

    const handleOffline = () => {
      dispatch({ type: OFFLINE_ACTIONS.SET_ONLINE_STATUS, payload: false });
      toast.error('Connection lost - working offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [state.syncQueue.length]);

  // Load cached data from IndexedDB
  const loadCachedData = async (database) => {
    try {
      const patients = await database.getAll(STORES.patients);
      const routes = await database.getAll(STORES.cachedRoutes);
      const inventory = await database.getAll(STORES.medicalInventory);

      dispatch({
        type: OFFLINE_ACTIONS.SET_CACHED_DATA,
        payload: {
          patients,
          routes,
          medicalInventory: inventory
        }
      });
    } catch (error) {
      console.error('Failed to load cached data:', error);
    }
  };

  // Load sync queue from IndexedDB
  const loadSyncQueue = async (database) => {
    try {
      const queue = await database.getAll(STORES.syncQueue);
      dispatch({ type: OFFLINE_ACTIONS.SET_SYNC_QUEUE, payload: queue });
    } catch (error) {
      console.error('Failed to load sync queue:', error);
    }
  };

  // Store data in IndexedDB
  const storeData = async (store, data) => {
    if (!db) return false;

    try {
      const tx = db.transaction(store, 'readwrite');
      await tx.objectStore(store).put(data);
      await tx.complete;
      return true;
    } catch (error) {
      console.error(`Failed to store data in ${store}:`, error);
      return false;
    }
  };

  // Get data from IndexedDB
  const getData = async (store, key = null) => {
    if (!db) return null;

    try {
      if (key) {
        return await db.get(store, key);
      } else {
        return await db.getAll(store);
      }
    } catch (error) {
      console.error(`Failed to get data from ${store}:`, error);
      return null;
    }
  };

  // Add item to sync queue
  const addToSyncQueue = async (data) => {
    if (!db) return false;

    try {
      const syncItem = {
        ...data,
        timestamp: new Date().toISOString(),
        id: Date.now().toString()
      };

      // Add to IndexedDB
      await storeData(STORES.syncQueue, syncItem);
      
      // Add to state
      dispatch({ type: OFFLINE_ACTIONS.ADD_TO_SYNC_QUEUE, payload: syncItem });

      console.log('📝 Item added to sync queue:', syncItem);
      return true;
    } catch (error) {
      console.error('Failed to add to sync queue:', error);
      return false;
    }
  };

  // Sync queued data when online
  const syncQueuedData = async () => {
    if (!state.isOnline || state.syncQueue.length === 0) return;

    console.log(`🔄 Syncing ${state.syncQueue.length} queued items...`);

    const itemsToSync = [...state.syncQueue];
    let syncedCount = 0;
    let failedCount = 0;

    for (const item of itemsToSync) {
      try {
        const response = await fetch(item.endpoint, {
          method: item.method || 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...item.headers
          },
          body: JSON.stringify(item.data)
        });

        if (response.ok) {
          // Remove from queue on success
          await removeFromSyncQueue(item.id);
          syncedCount++;
        } else {
          failedCount++;
          console.error(`Failed to sync item ${item.id}:`, response.statusText);
        }
      } catch (error) {
        failedCount++;
        console.error(`Error syncing item ${item.id}:`, error);
      }
    }

    if (syncedCount > 0) {
      toast.success(`Synced ${syncedCount} items successfully`);
      dispatch({ type: OFFLINE_ACTIONS.SET_LAST_SYNC_TIME, payload: new Date().toISOString() });
    }

    if (failedCount > 0) {
      toast.error(`Failed to sync ${failedCount} items`);
    }
  };

  // Remove item from sync queue
  const removeFromSyncQueue = async (itemId) => {
    if (!db) return false;

    try {
      await db.delete(STORES.syncQueue, itemId);
      dispatch({ type: OFFLINE_ACTIONS.REMOVE_FROM_SYNC_QUEUE, payload: itemId });
      return true;
    } catch (error) {
      console.error('Failed to remove from sync queue:', error);
      return false;
    }
  };

  // Cache patient data
  const cachePatientData = async (patient) => {
    const success = await storeData(STORES.patients, patient);
    if (success) {
      dispatch({
        type: OFFLINE_ACTIONS.UPDATE_CACHED_DATA,
        payload: {
          store: 'patients',
          data: [...state.cachedData.patients, patient]
        }
      });
    }
    return success;
  };

  // Cache route data
  const cacheRouteData = async (route) => {
    const success = await storeData(STORES.cachedRoutes, route);
    if (success) {
      dispatch({
        type: OFFLINE_ACTIONS.UPDATE_CACHED_DATA,
        payload: {
          store: 'routes',
          data: [...state.cachedData.routes, route]
        }
      });
    }
    return success;
  };

  // Update medical inventory
  const updateMedicalInventory = async (inventory) => {
    for (const [itemName, quantity] of Object.entries(inventory)) {
      await storeData(STORES.medicalInventory, { itemName, quantity });
    }
    
    dispatch({
      type: OFFLINE_ACTIONS.UPDATE_CACHED_DATA,
      payload: {
        store: 'medicalInventory',
        data: Object.entries(inventory).map(([itemName, quantity]) => ({ itemName, quantity }))
      }
    });
  };

  // Get cached patient by ID
  const getCachedPatient = async (patientId) => {
    return await getData(STORES.patients, patientId);
  };

  // Get cached routes
  const getCachedRoutes = async () => {
    return await getData(STORES.cachedRoutes);
  };

  // Clear all cached data
  const clearCache = async () => {
    if (!db) return false;

    try {
      const stores = Object.values(STORES);
      for (const store of stores) {
        await db.clear(store);
      }
      
      dispatch({
        type: OFFLINE_ACTIONS.SET_CACHED_DATA,
        payload: {
          patients: [],
          routes: [],
          medicalInventory: []
        }
      });
      
      dispatch({ type: OFFLINE_ACTIONS.SET_SYNC_QUEUE, payload: [] });
      
      console.log('🗑️ Cache cleared successfully');
      return true;
    } catch (error) {
      console.error('Failed to clear cache:', error);
      return false;
    }
  };

  const value = {
    ...state,
    addToSyncQueue,
    syncQueuedData,
    removeFromSyncQueue,
    cachePatientData,
    cacheRouteData,
    updateMedicalInventory,
    getCachedPatient,
    getCachedRoutes,
    clearCache,
    storeData,
    getData
  };

  return (
    <OfflineContext.Provider value={value}>
      {children}
    </OfflineContext.Provider>
  );
};

// Hook to use offline context
export const useOffline = () => {
  const context = useContext(OfflineContext);
  if (!context) {
    throw new Error('useOffline must be used within an OfflineProvider');
  }
  return context;
};

export default OfflineContext;
