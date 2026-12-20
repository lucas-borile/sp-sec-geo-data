/* Loading and acknowledgement lifecycle, independent of map controls. */
window.SPIncidentLoader = function (options) {
  'use strict';
  const {catalog, client, changed = () => {}} = options;
  const loaded = new Set();
  const loading = new Map();
  const failures = new Set();
  const chunks = new Map(catalog.map(chunk => [chunk.month, chunk]));
  const resident = new Map();
  const leases = new Map();
  let active = new Set();
  let clock = 0;
  const maxResidentBytes = options.maxResidentBytes ?? 96 * 1024 * 1024;
  const residentBytes = () => [...resident.values()].reduce((sum, item) => sum + item.bytes, 0);

  function trim() {
    let bytes = residentBytes();
    const candidates = [...resident].filter(([month]) => !active.has(month) && !leases.has(month)).sort((a,b) => a[1].used - b[1].used);
    const removed = [];
    for (const [month, item] of candidates) {
      if (bytes <= maxResidentBytes) break;
      resident.delete(month);
      loaded.delete(month);
      bytes -= item.bytes;
      removed.push(month);
    }
    if (removed.length) client.request('evict', {months: removed}).catch(() => {});
  }

  function retain(months) {
    const unique = [...new Set(months)];
    for (const month of unique) leases.set(month, (leases.get(month) || 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      for (const month of unique) {
        const count = leases.get(month) - 1;
        if (count) leases.set(month, count); else leases.delete(month);
      }
      trim();
    };
  }

  function setActive(months) { active = new Set(months); trim(); }

  function decode(encoded) {
    const binary = atob(encoded), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  async function readHttp(chunk) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), options.httpTimeoutMs ?? 30000);
    try {
      let response;
      try { response = await (options.fetch || window.fetch.bind(window))('data/incidents/' + (chunk.binary || chunk.file), {signal: controller.signal}); }
      catch (cause) { const error = new Error('Falha de conexão ao carregar ' + chunk.month); error.retryable = true; throw error; }
      if (!response.ok) {
        const error = new Error(`Arquivo de ocorrências indisponível: ${chunk.month} (HTTP ${response.status})`);
        error.retryable = response.status === 408 || response.status === 429 || response.status >= 500;
        throw error;
      }
      let body;
      try { body = chunk.binary ? await response.arrayBuffer() : await response.text(); }
      catch (cause) { const error = new Error('Transferência interrompida ao carregar ' + chunk.month); error.retryable = true; throw error; }
      if (chunk.binary) return body;
      // Read the existing numeric snapshot without executing a large dynamic script.
      const match = /^window\.SP_INCIDENT_CHUNKS=window\.SP_INCIDENT_CHUNKS\|\|\{\};window\.SP_INCIDENT_CHUNKS\['(\d{4}-\d{2})'\]='([A-Za-z0-9+/=]*)';\s*$/.exec(body);
      if (!match || match[1] !== chunk.month) throw new Error('Formato de pacote inválido: ' + chunk.month);
      return decode(match[2]);
    } finally { clearTimeout(timer); }
  }

  async function read(chunk) {
    if (/^https?:$/.test(location.protocol)) return readHttp(chunk);
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => finish(new Error('Tempo excedido ao carregar ' + chunk.month)), 30000);
      function finish(error) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        if (error) reject(error); else resolve();
      }
      script.src = 'data/incidents/' + chunk.file;
      script.onload = () => finish();
      script.onerror = () => finish(new Error('Arquivo de ocorrências indisponível: ' + chunk.month));
      document.head.append(script);
    });
    const encoded = window.SP_INCIDENT_CHUNKS?.[chunk.month];
    if (typeof encoded !== 'string') throw new Error('Pacote de ocorrências ausente: ' + chunk.month);
    delete window.SP_INCIDENT_CHUNKS[chunk.month];
    return decode(encoded);
  }

  async function readWithRetry(chunk) {
    for (let attempt = 0; ; attempt++) {
      try { return await (options.readChunk || read)(chunk); }
      catch (error) {
        if (!error.retryable || attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, (options.retryDelayMs ?? 250) * (attempt + 1)));
      }
    }
  }

  function loadMonth(month) {
    if (loaded.has(month)) { resident.get(month).used = ++clock; return Promise.resolve(); }
    if (loading.has(month)) return loading.get(month);
    const chunk = chunks.get(month);
    if (!chunk) return Promise.reject(new Error('Mês indisponível: ' + month));
    const promise = (async () => {
      try {
        const buffer = await readWithRetry(chunk);
        if (buffer.byteLength !== chunk.count * 24) throw new Error('Tamanho de pacote inválido: ' + month);
        await client.request('chunk', {month, buffer}, [buffer]);
        loaded.add(month);
        resident.set(month, {bytes: chunk.count * 32, used: ++clock});
        failures.delete(month);
      } catch (error) {
        failures.add(month);
        throw error;
      } finally {
        loading.delete(month);
        trim();
        changed();
      }
    })();
    loading.set(month, promise);
    return promise;
  }

  async function loadMonths(months) {
    const queue = [...new Set(months)];
    const release = retain(queue);
    try {
      await Promise.all(Array.from({length: Math.min(3, queue.length)}, async () => {
        while (queue.length) await loadMonth(queue.shift());
      }));
    } finally { release(); }
  }

  return {loadMonth, loadMonths, retain, setActive, loaded, failures, pending: () => loading.size,
    stats: () => ({residentBytes: residentBytes(), maxResidentBytes, months: resident.size, overBudget: residentBytes() > maxResidentBytes})};
};
