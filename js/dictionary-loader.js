const loadDictionary = (() => {
  const worker = navigator.serviceWorker;
  // A normal reload keeps its controller. A force reload bypasses it.
  const refresh = performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
    !worker?.controller;
  if (worker && location.protocol !== 'file:') {
    worker.register('dictionary-worker.js').catch(() => {});
  }

  async function load() {
    let text, status;
    try {
      const response = worker?.controller?.scriptURL === new URL('dictionary-worker.js', location.href).href
        ? await fetch(dictionaryUrl)
        : window.caches ? await cachedDictionary(refresh) : await downloadDictionary();
      if (!response.ok) throw new Error('Dictionary unavailable');
      text = await response.text();
      status = response.headers.get('X-Dictionary-Status') || '';
    } catch {
      const response = await fetch('data/Galatac-English-2026-May-14.tsv');
      if (!response.ok) throw new Error('Snapshot unavailable');
      text = await response.text();
      status = 'Using the May 2026 dictionary snapshot.';
    }
    const [header, ...lines] = text.split(/\r?\n/);
    if (!/^Galatac\t/i.test(header)) throw new Error('Invalid dictionary');
    const rows = lines.filter(line => line.includes('\t')).map(line => line.split('\t'));
    if (!rows.length) throw new Error('Empty dictionary');
    return {rows, status};
  }

  let pending;
  return () => pending ??= load();
})();
