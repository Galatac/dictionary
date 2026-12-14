const dictionaryUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTsRfDsnEPJ_R1HauI5vFNKd5ukedNLAZm51gVIPXPPkK9mq432BgxIPEmIhbWDLEMEu5u97QfFuoFo/pub?gid=1340253820&single=true&output=tsv";
const dictionaryCache = 'galatac-dictionary-v1';

// Both pages use the same TSV. Quotation marks in the notes are literal.
async function downloadDictionary() {
  const response = await fetch(dictionaryUrl, {cache: 'no-store', signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('Dictionary download failed');
  const text = await response.text();
  if (!/^Galatac\t/i.test(text) || !/\n[^\t\r\n]+\t/.test(text)) throw new Error('Invalid dictionary');
  return new Response(text);
}

async function cachedDictionary(refresh = false) {
  const cache = await caches.open(dictionaryCache).catch(() => null);
  const saved = await cache?.match(dictionaryUrl);
  if (saved && !refresh) return saved;
  try {
    const response = await downloadDictionary();
    await cache?.put(dictionaryUrl, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    if (!saved) throw error;
    return new Response(saved.body, {headers: {'X-Dictionary-Status': 'Using the last saved dictionary.'}});
  }
}
