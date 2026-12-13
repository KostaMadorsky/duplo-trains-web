// Settings kept in this browser only (localStorage). Nothing leaves the device.
//
// trains: per train, keyed by its permanent hub address ("mac:40:F3:...") once
//         known, before that by the browser's device id ("id:...").
// macs:   browser device id -> hub address, so a train's name shows before it
//         has answered.

const KEY = 'duplo-trains.v1';

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = { trains: {}, macs: {} };
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || 'null');
      if (saved && typeof saved === 'object') {
        this.data.trains = saved.trains || {};
        this.data.macs = saved.macs || {};
      }
    } catch { /* start fresh */ }
  }

  _flush() {
    try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage full or blocked */ }
  }

  macFor(deviceId) { return this.data.macs[deviceId] ?? null; }

  train(key) { return this.data.trains[key] ?? {}; }

  updateTrain(key, patch) {
    const next = { ...this.train(key), ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    this.data.trains[key] = next;
    this._flush();
  }

  /** The train answered with its hub address: move what was kept under its device id. */
  linkMac(deviceId, mac, before) {
    this.data.macs[deviceId] = mac;
    const macKey = `mac:${mac}`;
    const idKey = `id:${deviceId}`;
    const known = this.data.trains[macKey] ?? {};
    // What's already known by the hub address wins; this browser's newer bits fill in.
    this.data.trains[macKey] = { ...before, ...known, tiles: mergeTiles(known.tiles, before?.tiles) };
    delete this.data.trains[idKey];
    this._flush();
  }

  forget(deviceId) {
    delete this.data.trains[`id:${deviceId}`];
    delete this.data.macs[deviceId];
    this._flush();
  }

  export() { return JSON.stringify(this.data, null, 2); }
}

function mergeTiles(a = [], b = []) {
  const seen = new Map();
  for (const t of [...a, ...b]) seen.set(t[0], t);
  return [...seen.values()].sort((x, y) => x[0] - y[0]).slice(-20);
}
