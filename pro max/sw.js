// Service Worker for Quick e-Mart UG
const CACHE_NAME = 'quick-emart-v1';
const DYNAMIC_CACHE = 'quick-emart-dynamic-v1';

// Assets to cache on install
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-solid-900.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-brands-400.woff2',
  'https://ik.imagekit.io/kingstormtech/app%20icon.png?updatedAt=1770905395142'
];

// Offline fallback page
const OFFLINE_URL = '/offline.html';

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing Service Worker...', event);
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[Service Worker] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        // Create offline fallback page
        return caches.open(CACHE_NAME).then(cache => {
          const offlineHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Quick e-Mart UG | Offline</title>
    <meta name="theme-color" content="#f68b1e">
    <style>
        body {
            margin: 0;
            padding: 0;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background-color: #f5f5f5;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            text-align: center;
            color: #333;
        }
        .offline-container {
            background: white;
            padding: 40px;
            border-radius: 20px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            max-width: 90%;
            width: 400px;
            border-top: 5px solid #f68b1e;
        }
        .offline-icon {
            font-size: 64px;
            color: #f68b1e;
            margin-bottom: 20px;
        }
        h1 {
            color: #f68b1e;
            margin-bottom: 15px;
        }
        p {
            color: #666;
            line-height: 1.6;
            margin-bottom: 25px;
        }
        .reconnect-btn {
            background: linear-gradient(145deg, #f68b1e, #e07c1c);
            color: white;
            border: none;
            padding: 12px 30px;
            border-radius: 25px;
            font-weight: bold;
            cursor: pointer;
            text-decoration: none;
            display: inline-block;
            transition: all 0.3s;
        }
        .reconnect-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 15px rgba(246,139,30,0.3);
        }
    </style>
</head>
<body>
    <div class="offline-container">
        <div class="offline-icon">📱</div>
        <h1>You're Offline</h1>
        <p>Please check your internet connection. You can still browse previously viewed products.</p>
        <button onclick="location.reload()" class="reconnect-btn">Try Again</button>
    </div>
</body>
</html>`;
          
          return cache.put(OFFLINE_URL, new Response(offlineHtml, {
            headers: { 'Content-Type': 'text/html' }
          }));
        });
      })
      .then(() => self.skipWaiting())
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating Service Worker...', event);
  
  event.waitUntil(
    caches.keys()
      .then((keyList) => {
        return Promise.all(
          keyList.map((key) => {
            if (key !== CACHE_NAME && key !== DYNAMIC_CACHE) {
              console.log('[Service Worker] Removing old cache:', key);
              return caches.delete(key);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Network-first strategy for navigation requests
async function networkFirst(request) {
  try {
    // Try network first
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone());
      return networkResponse;
    }
  } catch (error) {
    console.log('[Service Worker] Network request failed, falling back to cache');
  }
  
  // Fallback to cache
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }
  
  // If it's a page navigation and no cache, show offline page
  if (request.mode === 'navigate') {
    return caches.match(OFFLINE_URL);
  }
  
  return new Response('Network error happened', {
    status: 408,
    headers: { 'Content-Type': 'text/plain' }
  });
}

// Cache-first strategy for static assets
async function cacheFirst(request) {
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }
  
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    console.log('[Service Worker] Failed to fetch:', request.url);
    
    // If it's an image request, return a fallback
    if (request.destination === 'image') {
      return caches.match('https://images.unsplash.com/photo-1556656793-08538906a9f8?ixlib=rb-4.0.3&auto=format&fit=crop&w=500&q=80');
    }
    
    return new Response('Not available offline', { status: 404 });
  }
}

// Fetch event - handle requests
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Skip cross-origin requests that aren't our CDNs
  if (!url.origin.includes('quick-emart') && 
      !url.origin.includes('ik.imagekit.io') &&
      !url.origin.includes('cdnjs.cloudflare.com') &&
      !url.origin.includes('firestore.googleapis.com') &&
      !url.origin.includes('firebase')) {
    return;
  }
  
  // Handle different request types
  if (request.mode === 'navigate' || 
      request.destination === 'document' ||
      request.url.includes('/?page=')) {
    // Navigation requests - Network First
    event.respondWith(networkFirst(request));
  } else if (
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'font' ||
    request.url.includes('manifest.json') ||
    request.url.includes('app%20icon')
  ) {
    // Static assets - Cache First
    event.respondWith(cacheFirst(request));
  } else if (request.destination === 'image') {
    // Images - Cache First with fallback
    event.respondWith(cacheFirst(request));
  } else {
    // Everything else - Network First
    event.respondWith(networkFirst(request));
  }
});

// Background sync for offline orders
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-orders') {
    console.log('[Service Worker] Syncing offline orders');
    event.waitUntil(syncOfflineOrders());
  }
});

// Push notifications
self.addEventListener('push', (event) => {
  console.log('[Service Worker] Push received');
  
  let notificationData = {
    title: 'Quick e-Mart UG',
    body: 'New updates available!',
    icon: 'https://ik.imagekit.io/kingstormtech/app%20icon.png?updatedAt=1770905395142',
    badge: 'https://ik.imagekit.io/kingstormtech/app%20icon.png?updatedAt=1770905395142'
  };
  
  if (event.data) {
    try {
      const data = event.data.json();
      notificationData = { ...notificationData, ...data };
    } catch (e) {
      console.log('[Service Worker] Push data parse error');
    }
  }
  
  event.waitUntil(
    self.registration.showNotification(notificationData.title, {
      body: notificationData.body,
      icon: notificationData.icon,
      badge: notificationData.badge,
      vibrate: [200, 100, 200],
      data: notificationData.data
    })
  );
});

// Notification click event
self.addEventListener('notificationclick', (event) => {
  console.log('[Service Worker] Notification click');
  
  event.notification.close();
  
  event.waitUntil(
    clients.openWindow('/')
  );
});

// Sync offline orders (placeholder function)
async function syncOfflineOrders() {
  // Implement when needed
  console.log('[Service Worker] Syncing orders...');
}