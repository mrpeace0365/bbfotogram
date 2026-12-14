// Basit bir service worker: PWA'nın "ana ekrana ekle" olarak kurulabilmesi için gereklidir.
// Uygulama Firestore/Storage'dan canlı veri çektiği için agresif önbellekleme YAPILMAZ;
// sadece "network-first" (önce internet, olmazsa önbellek) stratejisiyle küçük bir
// çevrimdışı yedek sağlanır. Bu sayede kullanıcı hep en güncel gönderileri görür.

// ---------------- PUSH BİLDİRİMLERİ (Firebase Cloud Messaging) ----------------
// Uygulama kapalıyken / telefon kilitliyken gelen bildirimleri bu service worker
// context'i karşılar (sayfa açık değilken JS kodu çalışmadığı için buraya taşındı).
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDHc3RCuytQvBsc5jVrJOrpDTnzlSwCq_I",
  authDomain: "fotoinsta.firebaseapp.com",
  projectId: "fotoinsta",
  storageBucket: "fotoinsta.firebasestorage.app",
  messagingSenderId: "63708819776",
  appId: "1:63708819776:web:4911ee121dd1561ebd0aa5"
});

try {
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = (payload.notification && payload.notification.title) || "Bb's Fotogram";
    const body = (payload.notification && payload.notification.body) || "";
    const data = payload.data || {};
    self.registration.showNotification(title, {
      body,
      icon: self.registration.scope + "icons/icon-192.png",
      badge: self.registration.scope + "icons/icon-192.png",
      data
    });
  });
} catch (err) {
  // Bazı tarayıcı/bağlam kombinasyonlarında messaging desteklenmeyebilir; sessizce geç.
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  let targetUrl = self.registration.scope;
  if (data.postId) targetUrl = self.registration.scope + `?post=${encodeURIComponent(data.postId)}`;

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          if ("navigate" in client) client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});

const CACHE_NAME = "bb-fotogram-v1";
const SHELL_FILES = ["/", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Sadece GET isteklerine dokunulur; Firestore/Storage/Netlify Functions çağrılarına
  // müdahale edilmez (her zaman doğrudan ağdan gitmeleri gerekir).
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/.netlify/")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        const resClone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("/")))
  );
});
