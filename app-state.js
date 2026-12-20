/* Observable state; controllers mutate their namespace, never the DOM as storage. */
window.SPState = (() => {
  'use strict';
  const namespaces = new Map();

  function create(name, initial) {
    if (namespaces.has(name)) throw new Error('Estado duplicado: ' + name);
    const listeners = new Set();
    let queued = false;
    const value = new Proxy({...initial}, {
      set(target, key, next) {
        if (Object.is(target[key], next)) return true;
        target[key] = next;
        if (!queued) {
          queued = true;
          queueMicrotask(() => {
            queued = false;
            for (const listener of listeners) listener({...target});
            window.dispatchEvent(new CustomEvent('sp:state-change', {detail: {name}}));
          });
        }
        return true;
      }
    });
    const store = {value, snapshot: () => ({...value}), subscribe(listener) {listeners.add(listener); return () => listeners.delete(listener);}};
    namespaces.set(name, store);
    return store;
  }

  return {create, get: name => namespaces.get(name), snapshot: () => Object.fromEntries([...namespaces].map(([name, store]) => [name, store.snapshot()]))};
})();
