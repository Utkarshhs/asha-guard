// AshaGuard Service Worker
// Provides offline functionality and caching for PWA

const CACHE_NAME = 'ashaguard-v1.0.0';
const STATIC_CACHE_NAME = 'ashaguard-static-v1.0.0';
const DYNAMIC_CACHE_NAME = 'ashaguard-dynamic-v1.0.0';
const MAP_CACHE_NAME = 'ashaguard-maps-v1.0.0';

// Cache URLs
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/static/js/bundle.js',
  '/static/css/main.css',
  'https://unpkg.com/leaflet@1.9.3/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.3/dist/leaflet.js'
];

// Map tile URLs for caching
const MAP_TILE_PATTERNS = [
  /^https:\/\/api\.mapbox\.com\/styles\/v1\/.*\/tiles\/\d+\/\d+\/\d+/
];

// Network timeout for requests
const NETWORK_TIMEOUT = 10000;

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('🛡️ AshaGuard Service Worker installing...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then((cache) => {
        console.log('📦 Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('✅ Static assets cached successfully');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('❌ Failed to cache static assets:', error);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('🔄 AshaGuard Service Worker activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== STATIC_CACHE_NAME && 
                cacheName !== DYNAMIC_CACHE_NAME && 
                cacheName !== MAP_CACHE_NAME) {
              console.log('🗑️ Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('✅ Service Worker activated');
        return self.clients.claim();
      })
      .catch((error) => {
        console.error('❌ Failed to activate service worker:', error);
      })
  );
});

// Fetch event - handle network requests with caching strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Handle different request types
  if (isMapTileRequest(url)) {
    event.respondWith(handleMapTileRequest(request));
  } else if (isAPIRequest(url)) {
    event.respondWith(handleAPIRequest(request));
  } else if (isStaticAsset(request)) {
    event.respondWith(handleStaticAssetRequest(request));
  } else {
    event.respondWith(handleDynamicRequest(request));
  }
});

// Check if request is for map tiles
function isMapTileRequest(url) {
  return MAP_TILE_PATTERNS.some(pattern => pattern.test(url.href));
}

// Check if request is for API
function isAPIRequest(url) {
  return url.pathname.startsWith('/api/');
}

// Check if request is for static asset
function isStaticAsset(request) {
  const url = new URL(request.url);
  return STATIC_ASSETS.includes(url.pathname) ||
         url.pathname.includes('/static/') ||
         url.pathname.endsWith('.css') ||
         url.pathname.endsWith('.js') ||
         url.pathname.endsWith('.png') ||
         url.pathname.endsWith('.jpg') ||
         url.pathname.endsWith('.svg') ||
         url.pathname.endsWith('.ico');
}

// Handle map tile requests with cache-first strategy
async function handleMapTileRequest(request) {
  try {
    const cache = await caches.open(MAP_CACHE_NAME);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      console.log('🗺️ Serving map tile from cache:', request.url);
      return cachedResponse;
    }

    // Try network
    try {
      const networkResponse = await fetchWithTimeout(request);
      
      if (networkResponse.ok) {
        console.log('🌐 Caching new map tile:', request.url);
        
        // Clone response before caching
        const responseClone = networkResponse.clone();
        await cache.put(request, responseClone);
        
        // Trim map cache
        trimCache(MAP_CACHE_NAME, 100);
        
        return networkResponse;
      }
    } catch (networkError) {
      console.warn('⚠️ Network failed for map tile, using cache if available:', networkError);
    }

    // Return cached version or network error
    return cachedResponse || new Response('Map tile not available offline', { 
      status: 503, 
      statusText: 'Service Unavailable' 
    });

  } catch (error) {
    console.error('❌ Map tile request failed:', error);
    return new Response('Map tile request failed', { 
      status: 500, 
      statusText: 'Internal Server Error' 
    });
  }
}

// Handle API requests with network-first strategy
async function handleAPIRequest(request) {
  try {
    // Try network first
    try {
      const networkResponse = await fetchWithTimeout(request);
      
      if (networkResponse.ok) {
        // Cache successful GET requests
        if (request.method === 'GET') {
          const cache = await caches.open(DYNAMIC_CACHE_NAME);
          const responseClone = networkResponse.clone();
          await cache.put(request, responseClone);
          trimCache(DYNAMIC_CACHE_NAME, 50);
        }
        
        return networkResponse;
      }
    } catch (networkError) {
      console.warn('⚠️ Network failed for API request, trying cache:', networkError);
    }

    // Fallback to cache for GET requests
    if (request.method === 'GET') {
      const cache = await caches.open(DYNAMIC_CACHE_NAME);
      const cachedResponse = await cache.match(request);
      
      if (cachedResponse) {
        console.log('📱 Serving API response from cache:', request.url);
        return cachedResponse;
      }
    }

    // Return offline response
    return new Response(JSON.stringify({
      error: 'Network unavailable',
      offline: true,
      message: 'This request failed because you are offline'
    }), {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('❌ API request failed:', error);
    return new Response(JSON.stringify({
      error: 'Request failed',
      offline: true,
      message: 'An error occurred while processing your request'
    }), {
      status: 500,
      statusText: 'Internal Server Error',
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Handle static asset requests with cache-first strategy
async function handleStaticAssetRequest(request) {
  try {
    const cache = await caches.open(STATIC_CACHE_NAME);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

    // Try network
    try {
      const networkResponse = await fetchWithTimeout(request);
      
      if (networkResponse.ok) {
        const responseClone = networkResponse.clone();
        await cache.put(request, responseClone);
        return networkResponse;
      }
    } catch (networkError) {
      console.warn('⚠️ Network failed for static asset:', networkError);
    }

    return cachedResponse || new Response('Asset not available offline', { 
      status: 503, 
      statusText: 'Service Unavailable' 
    });

  } catch (error) {
    console.error('❌ Static asset request failed:', error);
    return new Response('Asset request failed', { 
      status: 500, 
      statusText: 'Internal Server Error' 
    });
  }
}

// Handle dynamic requests with network-first strategy
async function handleDynamicRequest(request) {
  try {
    // Try network first
    try {
      const networkResponse = await fetchWithTimeout(request);
      
      if (networkResponse.ok) {
        // Cache successful responses
        const cache = await caches.open(DYNAMIC_CACHE_NAME);
        const responseClone = networkResponse.clone();
        await cache.put(request, responseClone);
        trimCache(DYNAMIC_CACHE_NAME, 50);
        return networkResponse;
      }
    } catch (networkError) {
      console.warn('⚠️ Network failed for dynamic request, trying cache:', networkError);
    }

    // Fallback to cache
    const cache = await caches.open(DYNAMIC_CACHE_NAME);
    const cachedResponse = await cache.match(request);
    
    if (cachedResponse) {
      console.log('📱 Serving dynamic content from cache:', request.url);
      return cachedResponse;
    }

    // Return offline page for navigation requests
    if (request.mode === 'navigate') {
      return caches.match('/') || new Response('Offline', { 
        status: 503, 
        statusText: 'Service Unavailable' 
      });
    }

    return new Response('Content not available offline', { 
      status: 503, 
      statusText: 'Service Unavailable' 
    });

  } catch (error) {
    console.error('❌ Dynamic request failed:', error);
    return new Response('Request failed', { 
      status: 500, 
      statusText: 'Internal Server Error' 
    });
  }
}

// Fetch with timeout
function fetchWithTimeout(request, timeout = NETWORK_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Network timeout'));
    }, timeout);

    fetch(request)
      .then((response) => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

// Trim cache to a maximum number of items
async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await cache.delete(keys[0]);
      await trimCache(cacheName, maxItems);
    }
  } catch (error) {
    console.error(`❌ Failed to trim cache ${cacheName}:`, error);
  }
}

// Background sync for queued requests
self.addEventListener('sync', (event) => {
  console.log('🔄 Background sync triggered:', event.tag);
  
  if (event.tag === 'ashaguard-sync') {
    event.waitUntil(processSyncQueue());
  }
});

// Process sync queue
async function processSyncQueue() {
  try {
    // Get sync queue from IndexedDB
    const syncQueue = await getSyncQueue();
    
    if (syncQueue.length === 0) {
      console.log('📭 Sync queue is empty');
      return;
    }

    console.log(`📤 Processing ${syncQueue.length} queued requests...`);

    for (const item of syncQueue) {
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
          await removeFromSyncQueue(item.id);
          console.log('✅ Synced item:', item.id);
        } else {
          console.error('❌ Failed to sync item:', item.id, response.statusText);
        }
      } catch (error) {
        console.error('❌ Error syncing item:', item.id, error);
      }
    }

  } catch (error) {
    console.error('❌ Background sync failed:', error);
  }
}

// Get sync queue from IndexedDB
async function getSyncQueue() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('AshaGuardDB', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['syncQueue'], 'readonly');
      const store = transaction.objectStore('syncQueue');
      const getAllRequest = store.getAll();
      
      getAllRequest.onerror = () => reject(getAllRequest.error);
      getAllRequest.onsuccess = () => resolve(getAllRequest.result);
    };
  });
}

// Remove item from sync queue
async function removeFromSyncQueue(itemId) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('AshaGuardDB', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['syncQueue'], 'readwrite');
      const store = transaction.objectStore('syncQueue');
      const deleteRequest = store.delete(itemId);
      
      deleteRequest.onerror = () => reject(deleteRequest.error);
      deleteRequest.onsuccess = () => resolve();
    };
  });
}

// Push notification handling
self.addEventListener('push', (event) => {
  console.log('📬 Push notification received:', event);
  
  const options = {
    body: 'New emergency alert or update available',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'explore',
        title: 'View Details',
        icon: '/favicon.ico'
      },
      {
        action: 'close',
        title: 'Close',
        icon: '/favicon.ico'
      }
    ]
  };

  if (event.data) {
    let data = {};
    try {
      data = event.data.json();
    } catch (e) {
      console.warn('⚠️ Push payload is not valid JSON, falling back to text.');
      data = { body: event.data.text() };
    }
    options.body = data.body || options.body;
    options.title = data.title || 'AshaGuard Alert';
    options.data = { ...options.data, ...data };
  }

  event.waitUntil(
    self.registration.showNotification(options.title || 'AshaGuard', options)
  );
});

// Notification click handling
self.addEventListener('notificationclick', (event) => {
  console.log('🔔 Notification clicked:', event);
  
  event.notification.close();

  if (event.action === 'explore') {
    event.waitUntil(
      clients.openWindow('/dashboard')
    );
  } else if (event.action === 'close') {
    // Just close the notification
  } else {
    // Default action - open the app
    event.waitUntil(
      clients.matchAll().then((clientList) => {
        for (const client of clientList) {
          if (client.url === '/' && 'focus' in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow('/');
        }
      })
    );
  }
});

console.log('🛡️ AshaGuard Service Worker loaded successfully');
