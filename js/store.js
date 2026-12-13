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
    this.data = { version: 2, trains: {}, macs: {} };
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || 'null');
      if (saved && typeof saved === 'object') {
        this.data.trains = saved.trains || {};
        this.data.macs = saved.macs || {};
        // Version 1 didn't record which trains were on the page: every train it
        // knew by its hub address had been added, so show those again.
        if (!saved.version) {
          for (const [key, t] of Object.entries(this.data.trains)) if (key.startsWith('mac:')) t.added = true;
        }
      }
    } catch { /* start fresh */ }
    this.data.version = 2;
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

  /** Whether any train has connected in this browser, so pairing is understood. */
  everPaired() {
    return Object.values(this.data.trains).some((t) => t.paired || t.added);
  }

  /** Hub addresses of the trains on the page, to show again after a reload. */
  addedMacs() {
    return Object.entries(this.data.trains)
      .filter(([key, t]) => key.startsWith('mac:') && t.added)
      .map(([key]) => key.slice(4));
  }

  /** Take a train off the page. Its name, colour and tiles are kept for next time. */
  forget(deviceId, mac) {
    delete this.data.trains[`id:${deviceId}`];
    delete this.data.macs[deviceId];
    if (mac && this.data.trains[`mac:${mac}`]) delete this.data.trains[`mac:${mac}`].added;
    this._flush();
  }

  export() { return JSON.stringify(this.data, null, 2); }
}

function mergeTiles(a = [], b = []) {
  const seen = new Map();
  for (const t of [...a, ...b]) seen.set(t[0], t);
  return [...seen.values()].sort((x, y) => x[0] - y[0]).slice(-20);
}
