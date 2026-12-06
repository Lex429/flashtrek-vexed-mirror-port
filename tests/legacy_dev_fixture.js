/* Explicit Danube fixture for regressions written before the Crossfield Dev start. */
(() => {
  'use strict';
  Object.defineProperty(window, 'nativeSolTraffic', {
    configurable: true,
    set(owner) {
      // Isolated contact/transaction fixtures omit the galaxy's full roster.
      // Keep their synthetic crews out of the production roster migration.
      const isolated = state => state?.civilianTraffic?.ships?.length < 40;
      Object.defineProperty(window, 'nativeSolTraffic', {
        configurable: true,
        writable: true,
        value: Object.freeze({
          ...owner,
          permits(state, holder, system) {
            return isolated(state) || owner.permits(state, holder, system);
          },
          reconcile(state, options) {
            return isolated(state) ? {moved: 0, residents: 0} : owner.reconcile(state, options);
          }
        })
      });
    }
  });
  Object.defineProperty(window, 'startNativeDevGame', {
    configurable: true,
    set(start) {
      Object.defineProperty(window, 'startNativeDevGame', {
        configurable: true,
        writable: true,
        value(...args) {
          const result = start.apply(this, args);
          const state = window.nativeNpcDev?.getState();
          if (!state) return result;
          // Use the real Dev ship selector so artwork and every owner follow
          // the same hull change as an ordinary player action.
          document.querySelector('#devToolsBtn').click();
          const selector = document.querySelector('[data-dev-ship]');
          selector.value = '7';
          document.querySelector('[data-dev-equip]').click();
          const equipment = window.nativeShipEquipment.ensure(state);
          const quantum = equipment.slots.ability.findIndex(id => equipment.instances[id]?.modelId === 'mining-laser-quantum');
          if (quantum >= 0) window.nativeShipEquipment.move(state, {
            category: 'ability', fromType: 'slot', fromIndex: quantum,
            toType: 'locker', toIndex: equipment.locker.length
          });
          const basic = equipment.locker.findIndex(id => equipment.instances[id]?.modelId === 'mining-laser-basic');
          if (basic >= 0 && !equipment.slots.ability[0]) window.nativeShipEquipment.move(state, {
            category: 'ability', fromType: 'locker', fromIndex: basic,
            toType: 'slot', toIndex: 0
          });
          state.devMode = false;
          try { window.nativeSolAsteroids.setDevSamples(state); }
          finally { state.devMode = true; }
          window.nativeShipSystems.invalidate(state);
          window.nativeSaveStorage.write(state);
          return result;
        }
      });
    }
  });
})();
