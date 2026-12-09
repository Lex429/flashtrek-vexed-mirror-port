/* Only unresolved questions use the optional local sentence matcher. */
(() => {
  'use strict';
  let worker, ready = false, serial = 0, retryAt = 0, loadingTimer;
  const pending = new Map();

  function stop() {
    clearTimeout(loadingTimer);
    worker?.terminate();
    worker = null;
    ready = false;
    retryAt = Date.now() + 60000;
    for (const finish of pending.values()) finish(null);
  }
  function warm() {
    if (worker || Date.now() < retryAt || typeof Worker === 'undefined' ||
        typeof WebAssembly === 'undefined' || navigator.connection?.saveData) return;
    try {
      worker = new Worker('captain-intents-worker.js?v=1', {type:'module'});
      worker.onerror = stop;
      worker.onmessage = ({data}) => {
        if (data.failed) return stop();
        if (data.ready) {
          ready = true;
          clearTimeout(loadingTimer);
        } else pending.get(data.id)?.(data.intent);
      };
      loadingTimer = setTimeout(stop, 90000);
    } catch { stop(); }
  }
  function match(text) {
    if (!ready || text.length > 240) return Promise.resolve(null);
    const id = ++serial;
    return new Promise(resolve => {
      const finish = intent => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(intent);
      };
      const timer = setTimeout(() => finish(null), 1200);
      pending.set(id,finish);
      try { worker.postMessage({id,text}); } catch { stop(); }
    });
  }
  window.nativeCaptainIntents = Object.freeze({warm, match, get ready(){return ready;}});
})();
