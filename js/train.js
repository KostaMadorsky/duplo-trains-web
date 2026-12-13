// One DUPLO train over Web Bluetooth: keeps the connection while the train is
// awake, tracks what it reports and sends the cab's commands.
// A port of train.py from the duplo_train Home Assistant integration.

import * as p from './protocol.js';

const SETTLE_MS = 500;        // the hub drops commands sent right after connecting
const SETUP_GAP_MS = 50;      // between the requests sent at connect
const CONFIRM_MS = 1500;      // wait for the hub to confirm subscriptions
const CONFIRM_RETRIES = 3;    // then send unconfirmed ones again, this many times
const ANSWER_MS = 4000;       // no reply by then: the link most likely isn't bonded
const RETRY_MS = [2000, 5000, 10000, 20000, 30000]; // reconnect backoff without advertisement watching
const LOW_BATTERY_PERCENT = 20;
const FRAME_HISTORY = 200;
const TILE_HISTORY = 20;

export const LOW_BATTERY = LOW_BATTERY_PERCENT;

// The train's body colour; the cab tints itself with it. "none" keeps it grey.
export const TRAIN_COLOURS = ['none', 'yellow', 'green', 'red', 'blue', 'orange', 'purple', 'pink'];

/** A colour the name mentions ("DUPLO Train - Yellow"), as the integration starts with. */
export function colourFromName(name) {
  const lower = String(name || '').toLowerCase();
  return TRAIN_COLOURS.find((c) => c !== 'none' && lower.includes(c)) ?? 'none';
}

/**
 * Stands in for a train this browser has added before but can't reach yet:
 * Chrome doesn't hand a page its Bluetooth devices back after a reload (unless
 * an experimental flag is on), so the train has to be picked again. Its cab
 * still shows the saved name, colour, tiles and battery.
 */
export class SavedDevice extends EventTarget {
  constructor(mac) {
    super();
    this.id = `saved:${mac}`;
    this.mac = mac;
    this.name = 'DUPLO Train';
    this.saved = true;
    this.gatt = { connected: false, disconnect() {} };
  }
}

export class Train extends EventTarget {
  /**
   * @param {BluetoothDevice} device
   * @param {import('./store.js').Store} store
   */
  constructor(device, store) {
    super();
    this.device = device;
    this.store = store;
    this.hubMac = device.saved ? device.mac : store.macFor(device.id);
    const saved = this.settings;
    this.keepConnected = saved.keepConnected ?? true;
    this.state = 'idle';            // idle, connecting, connected
    this.error = null;              // why the last attempt failed
    this.noAnswer = false;          // connected but the hub ignores us: not bonded
    this.battery = saved.battery ?? null;
    this.lowVoltageAlert = null;
    this.speedSetpoint = 0;
    this.light = saved.light ?? null;  // the hub doesn't report it: the last colour set here
    this.volume = null;
    this.starTile = null;
    this.measuredSpeed = null;
    this.motor = null;
    this.voltage = null;
    this.tiles = saved.tiles ?? [];
    this.colour = saved.colour ?? colourFromName(this.name);
    this.subscribed = new Set();    // "port:mode" the hub confirmed, this connection
    this._volumeRead = false;       // the hub told us its volume, this connection  // [[epoch ms, tile name], ...], oldest first
    this.frames = [];
    this._char = null;
    this._queue = Promise.resolve();
    this._tracker = new p.TileTracker();
    this._retry = 0;
    this._retryTimer = null;
    this._watching = false;
    this._answerTimer = null;
    this._onNotify = (ev) => this._onNotification(new Uint8Array(ev.target.value.buffer));
    this._onDisconnect = () => this._disconnected();
    this._onAdvert = () => this._advertised();
    device.addEventListener('gattserverdisconnected', this._onDisconnect);
  }

  get id() { return this.device.id; }
  get key() { return this.hubMac ? `mac:${this.hubMac}` : `id:${this.device.id}`; }
  get settings() { return this.store.train(this.key); }
  get name() { return this.settings.name || this.device.name || 'DUPLO Train'; }
  get connected() { return this.state === 'connected'; }

  /** A saved train that has to be picked in the browser's chooser again. */
  get needsPick() { return !!this.device.saved; }

  get moving() {
    if (this.motor !== null) return this.motor !== 0;
    if (this.measuredSpeed !== null) return this.measuredSpeed !== 0;
    return this.speedSetpoint !== 0;
  }

  get batteryLow() {
    if (this.lowVoltageAlert) return true;
    if (this.battery === null) return this.lowVoltageAlert;
    return this.battery <= LOW_BATTERY_PERCENT;
  }

  rename(name) {
    this._save({ name: String(name || '').trim().slice(0, 40) || undefined });
    this._changed();
  }

  /** The train's body colour, which tints its cab. Kept here, not sent to the train. */
  setColour(colour) {
    this.colour = TRAIN_COLOURS.includes(colour) ? colour : 'none';
    this._save({ colour: this.colour });
    this._changed();
  }

  _save(patch) { this.store.updateTrain(this.key, patch); }

  _changed() { this.dispatchEvent(new Event('change')); }

  // Connection ------------------------------------------------------------

  async connect() {
    // Only a click can open the chooser, so a saved train waits for one (reconnect).
    if (this.state !== 'idle' || this.needsPick) return;
    clearTimeout(this._retryTimer);
    this.state = 'connecting';
    this.error = null;
    this.noAnswer = false;
    this._changed();
    try {
      const server = await this.device.gatt.connect();
      const service = await server.getPrimaryService(p.SERVICE_UUID);
      const char = await service.getCharacteristic(p.CHARACTERISTIC_UUID);
      char.addEventListener('characteristicvaluechanged', this._onNotify);
      await char.startNotifications();
      this._char = char;
    } catch (err) {
      this.state = 'idle';
      this.error = describe(err);
      // Retrying can't fix a pairing the train refuses: wait for Connect after it's paired again.
      this.pairingFailed = /^Pairing failed/.test(this.error);
      // Pairing tries in a row that failed, to suggest pairing by hand after a second one.
      if (this.pairingFailed) this.pairFailures = (this.pairFailures || 0) + 1;
      try { this.device.gatt.disconnect(); } catch { /* already gone */ }
      this._changed();
      this._scheduleRetry();
      throw err;
    }
    this.state = 'connected';
    this.pairFailures = 0;
    // It works in this browser, so the pairing steps can fold away.
    if (!this.settings.paired) this._save({ paired: true });
    this._retry = 0;
    this.subscribed.clear();
    this._volumeRead = false;
    this._tracker = new p.TileTracker();
    this._stopWatching();
    this._changed();

    await sleep(SETTLE_MS);
    this._answerTimer = setTimeout(() => {
      this.noAnswer = true;
      this._changed();
    }, ANSWER_MS);
    const init = [
      p.batteryEnableUpdates(), p.batteryRequest(),
      p.lowVoltageAlertEnable(), p.lowVoltageAlertRequest(),
      // Fixed subscriptions: the tile reader says it's output-only, so port
      // discovery would never subscribe to it.
      ...p.SUBSCRIPTIONS.map(([port, mode, delta]) => p.inputFormatSetup(port, mode, delta)),
      p.hubPropertyRequest(p.PROPERTY_PRIMARY_MAC),
      p.hubPropertyRequest(p.PROPERTY_SPEAKER_VOLUME),
    ];
    // Spaced out: a Bluetooth proxy dropped the end of a burst sent all at once
    // (the yellow train, 2026-12-13: no speedometer, voltage or volume).
    const char = this._char;
    for (const f of init) {
      if (this._char !== char) return;
      await this._write(f).catch(() => {});
      await sleep(SETUP_GAP_MS);
    }
    this._confirmSubscriptions(char);
  }

  // Send again any subscription, or the volume request, the hub hasn't answered.
  // The hub confirms each subscription with a port input format message.
  async _confirmSubscriptions(char) {
    const unconfirmed = () => {
      const frames = p.SUBSCRIPTIONS
        .filter(([port, mode]) => !this.subscribed.has(`${port}:${mode}`))
        .map(([port, mode, delta]) => p.inputFormatSetup(port, mode, delta));
      if (!this._volumeRead) frames.push(p.hubPropertyRequest(p.PROPERTY_SPEAKER_VOLUME));
      return frames;
    };
    for (let i = 0; i < CONFIRM_RETRIES; i += 1) {
      await sleep(CONFIRM_MS);
      const frames = unconfirmed();
      if (this._char !== char || !frames.length) return;
      try {
        for (const f of frames) { await this._write(f); await sleep(SETUP_GAP_MS); }
      } catch { return; }
    }
    await sleep(CONFIRM_MS);
    const left = unconfirmed();
    if (this._char === char && left.length) {
      console.warn(`${this.name}: the train didn't answer ${left.map(p.toHex).join(', ')}; press Reconnect to try again`);
    }
  }

  /** Drop the connection, if any, and connect again now. */
  async reconnect() {
    this._setKeep(true);
    this.pairingFailed = false;
    if (this.needsPick) {
      this.dispatchEvent(new Event('pick', { bubbles: false }));
      return;
    }
    this._dropLink();
    this.state = 'idle';
    this._retry = 0;
    await this.connect();
  }

  /** Stay connected (and reconnect whenever the train wakes), or let it go. */
  async setKeepConnected(keep) {
    this._setKeep(keep);
    if (keep) {
      this._retry = 0;
      if (this.state === 'idle') await this.connect().catch(() => {});
    } else {
      clearTimeout(this._retryTimer);
      this._stopWatching();
      this._dropLink();
      this.state = 'idle';
      this.error = null;
      this._changed();
    }
  }

  _setKeep(keep) {
    this.keepConnected = keep;
    this._save({ keepConnected: keep });
  }

  _dropLink() {
    clearTimeout(this._answerTimer);
    if (this._char) this._char.removeEventListener('characteristicvaluechanged', this._onNotify);
    this._char = null;
    try { if (this.device.gatt.connected) this.device.gatt.disconnect(); } catch { /* ignore */ }
  }

  _disconnected() {
    if (this.state === 'idle' && !this._char) return;
    clearTimeout(this._answerTimer);
    this._char = null;
    this.state = 'idle';
    this.measuredSpeed = null;
    this.motor = null;
    this.speedSetpoint = 0;
    this._changed();
    this._scheduleRetry();
  }

  // While the train sleeps, wait for it to advertise again where the browser
  // can tell us (Chrome's watchAdvertisements); otherwise retry with backoff.
  async _scheduleRetry() {
    if (this.needsPick || this.pairingFailed) return;
    if (!this.keepConnected || this.state !== 'idle' || this._disposed) return;
    if (this.device.watchAdvertisements && !this._noWatch) {
      if (this._watching) return;
      try {
        this.device.addEventListener('advertisementreceived', this._onAdvert);
        await this.device.watchAdvertisements();
        this._watching = true;
        return;
      } catch {
        this._noWatch = true;
        this.device.removeEventListener('advertisementreceived', this._onAdvert);
      }
    }
    const wait = RETRY_MS[Math.min(this._retry, RETRY_MS.length - 1)];
    this._retry += 1;
    clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => {
      if (this.keepConnected && this.state === 'idle' && document.visibilityState !== 'hidden') {
        this.connect().catch(() => {});
      } else {
        this._scheduleRetry();
      }
    }, wait);
  }

  _advertised() {
    if (this.keepConnected && this.state === 'idle' && !this.pairingFailed) this.connect().catch(() => {});
  }

  _stopWatching() {
    if (!this._watching) return;
    this._watching = false;
    this.device.removeEventListener('advertisementreceived', this._onAdvert);
    // Ending the watch needs an AbortSignal; harmless to leave it running.
  }

  dispose() {
    this._disposed = true;
    clearTimeout(this._retryTimer);
    this._stopWatching();
    this.device.removeEventListener('gattserverdisconnected', this._onDisconnect);
    this._dropLink();
  }

  // Writing ---------------------------------------------------------------

  // Web Bluetooth allows one GATT operation at a time, so writes queue up.
  _write(frame) {
    const run = async () => {
      const char = this._char;
      if (!char) throw new Error(`${this.name} isn't connected`);
      this._record('out', frame);
      if (char.writeValueWithoutResponse) await char.writeValueWithoutResponse(frame);
      else await char.writeValue(frame);
    };
    const next = this._queue.then(run, run);
    this._queue = next.catch(() => {});
    return next;
  }

  async setSpeed(speed) {
    const v = Math.max(-100, Math.min(100, Math.round(speed)));
    await this._write(p.motor(v));
    this.speedSetpoint = v;
    this._changed();
  }

  stop() { return this.setSpeed(0); }

  horn() { return this._write(p.horn()); }

  async setLight(colour) {
    await this._write(p.light(colour));
    this.light = colour;
    this._save({ light: colour });
    this._changed();
  }

  async setStarTile(name) {
    await this._write(p.starTileSound(name));
    this.starTile = name;
    this._changed();
  }

  async setVolume(level) {
    const v = Math.max(0, Math.min(100, Math.round(level)));
    await this._write(p.speakerVolume(v));
    this.volume = v;
    this._changed();
    // Read it back, so the value shown is the one the train holds.
    await this._write(p.hubPropertyRequest(p.PROPERTY_SPEAKER_VOLUME));
  }

  // Reading ---------------------------------------------------------------

  _record(direction, frame) {
    this.frames.push(`${new Date().toISOString()} ${direction} ${p.toHex(frame)}`);
    if (this.frames.length > FRAME_HISTORY) this.frames.shift();
  }

  _answered() {
    if (this._answerTimer) clearTimeout(this._answerTimer);
    this._answerTimer = null;
    if (this.noAnswer) this.noAnswer = false;
  }

  _onNotification(frame) {
    this._record('in', frame);
    const msg = p.parse(frame);
    switch (msg.type) {
      case 'battery':
        this._answered();
        // The reading sags under motor load: keep the last one taken at rest.
        if (msg.percent >= 0 && msg.percent <= 100 && (this.battery === null || !this.moving || !this._hadBattery)) {
          this.battery = msg.percent;
          this._hadBattery = true;
          this._save({ battery: msg.percent });
        }
        break;
      case 'property':
        this._answered();
        if (msg.prop === p.PROPERTY_PRIMARY_MAC) {
          const mac = p.formatMac(msg.value);
          if (mac && mac !== this.hubMac) this._adoptMac(mac);
        } else if (msg.prop === p.PROPERTY_SPEAKER_VOLUME && msg.value.length) {
          this.volume = msg.value[0];
          this._volumeRead = true;
        }
        break;
      case 'alert':
        this._answered();
        if (msg.alert === p.ALERT_LOW_VOLTAGE) this.lowVoltageAlert = msg.active;
        break;
      case 'inputFormat':
        this._answered();
        this.subscribed.add(`${msg.port}:${msg.mode}`);
        return;
      case 'value':
        this._answered();
        this._onPortValue(msg);
        break;
      default:
        return;
    }
    this._changed();
  }

  // The hub's permanent address names the train's settings, so they follow it
  // across browsers' device ids and its changing Bluetooth addresses.
  _adoptMac(mac) {
    const before = this.settings;
    this.hubMac = mac;
    this.store.linkMac(this.device.id, mac, before);
    const after = this.settings;
    this.tiles = after.tiles ?? this.tiles;
    if (this.light === null) this.light = after.light ?? null;
    if (after.colour) this.colour = after.colour;
    // Shown again after a reload, until it's removed from the page.
    this.store.updateTrain(this.key, { added: true, paired: true });
    // The page checks whether this train is already here under another device id.
    this.dispatchEvent(new Event('identified'));
  }

  _onPortValue(msg) {
    if (msg.port === p.PORT_TAG) {
      const code = p.decodeUnsigned(msg.raw);
      const name = this._tracker.update(code);
      if (name) {
        const at = Date.now();
        this.tiles = [...this.tiles, [at, name]].slice(-TILE_HISTORY);
        this._save({ tiles: this.tiles });
        this.dispatchEvent(new CustomEvent('tile', { detail: { name, code, at } }));
      }
    } else if (msg.port === p.PORT_SPEEDOMETER) {
      this.measuredSpeed = p.decodeSigned(msg.raw.subarray(0, 1));
    } else if (msg.port === p.PORT_VOLTAGE) {
      this.voltage = p.decodeUnsigned(msg.raw.subarray(0, 2));
    } else if (msg.port === p.PORT_MULTI) {
      const power = p.motorEvent(msg.raw);
      if (power !== null) {
        this.motor = power;
        // The speedometer reports only changes; a stopped motor means 0.
        if (power === 0 && this.measuredSpeed === null) this.measuredSpeed = 0;
        return;
      }
      const star = p.starTileEvent(msg.raw);
      if (star) this.starTile = star;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function describe(err) {
  const text = (err?.message || String(err)).replace(/\.+$/, '');
  if (/range|unreachable|Connection attempt failed|timed? ?out|not found/i.test(text)) {
    return 'The train is asleep or out of range';
  }
  // A pairing the train no longer accepts, e.g. after the LEGO app updated or repaired it.
  if (/authenticat|pair|encrypt|insufficient/i.test(text)) {
    return "Pairing failed. Remove DUPLO Train in this device's Bluetooth settings, pair it again, then press Connect";
  }
  if (/disconnected/i.test(text)) return 'The train dropped the connection. Is Home Assistant or the LEGO app using it?';
  return text;
}
