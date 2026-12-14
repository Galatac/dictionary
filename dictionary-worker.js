importScripts('js/dictionary-source.js');

// Only handle the dictionary request. A hard refresh bypasses this worker.
self.addEventListener('fetch', event => {
  if (event.request.method === 'GET' && event.request.url === dictionaryUrl) {
    event.respondWith(cachedDictionary());
  }
});
