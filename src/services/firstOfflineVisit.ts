/** On a first deep link, the route may finish loading before the new worker
 * claims this tab. Offer only the already-requested public build files to
 * Workbox's cache listener. only-if-cached prevents any extra network traffic;
 * the normal request path remains available if a browser declined storage.
 */
export function retainFirstOfflineVisit() {
  if (!('serviceWorker' in navigator) || navigator.serviceWorker.controller) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const urls = new Set<string>();
    for (const entry of performance.getEntriesByType('resource')) {
      const url = new URL(entry.name, location.href);
      if (url.origin === location.origin && !url.search &&
          /^\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8}\.(?:js|css|wasm)$/.test(url.pathname)) {
        urls.add(url.href);
        if (urls.size === 80) break;
      }
    }
    const urlsToCache = Array.from(urls, url => [url, {cache: 'only-if-cached', mode: 'same-origin', credentials: 'omit'}]);
    if (urlsToCache.length) navigator.serviceWorker.controller?.postMessage({type:'CACHE_URLS',payload:{urlsToCache}});
  }, {once: true});
}
