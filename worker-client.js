/* Correlate requests, expire them and reject all pending work on worker failure. */
window.SPWorkerClient = function (worker, options) {
  'use strict';
  options = options || {};
  const pending = new Map();
  let next = 0;
  let failed = null;
  const timeout = options.timeout ?? 60000;

  function request(type, payload = {}, transfers = []) {
    if (failed) return Promise.reject(failed);
    return new Promise((resolve, reject) => {
      const request = ++next;
      const timer = setTimeout(() => {
        pending.delete(request);
        reject(new Error(`Tempo excedido ao processar ${type}.`));
      }, timeout);
      pending.set(request, {resolve, reject, timer, type});
      try {
        worker.postMessage({...payload, type, request}, transfers);
      } catch (error) {
        clearTimeout(timer);
        pending.delete(request);
        reject(error);
      }
    });
  }

  function receive(message) {
    const reply = pending.get(message.request);
    if (!reply) return false;
    if (message.type === 'error' && message.operation && message.operation !== reply.type) return false;
    if (message.type !== reply.type && message.type !== 'error' && !(message.type === 'loaded' && reply.type === 'chunk')) return false;
    clearTimeout(reply.timer);
    pending.delete(message.request);
    if (message.error) reply.reject(new Error(message.error));
    else reply.resolve(message);
    return true;
  }

  function fail(error) {
    failed = error instanceof Error ? error : new Error(String(error));
    for (const reply of pending.values()) {
      clearTimeout(reply.timer);
      reply.reject(failed);
    }
    pending.clear();
  }

  return {request, receive, fail, pending: () => pending.size};
};
