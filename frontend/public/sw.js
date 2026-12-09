// Service worker minimal : permet l'installation de l'application. Il ne met rien en cache et ne modifie aucune requête.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
