// LEGO Wireless Protocol 3 frames for the DUPLO interactive train hub
// (10427/10428, advertised system type 0x21).
//
// A port of protocol.py from the duplo_train Home Assistant integration. The
// port map and tile codes were measured on a real hub on 2026-12-12; motor,
// light and horn frames come from micschr0/duplo-train-10427-ble2mqtt and
// stasfeelin/duplo-train (both MIT).

export const SERVICE_UUID = '00001623-1212-efde-1623-785feabcd123';
export const CHARACTERISTIC_UUID = '00001624-1212-efde-1623-785feabcd123';
export const LEGO_MANUFACTURER_ID = 0x0397;

export const PORT_MOTOR = 0x32;       // POWER, SPEED (output)
export const PORT_TAG = 0x33;         // tile reader: says output-only, but delivers TAG values
export const PORT_MULTI = 0x34;       // LED and horn commands; EVENTS input mode 1
export const PORT_VOLTAGE = 0x35;     // VLT L (mode 0), millivolts
export const PORT_SPEEDOMETER = 0x36; // SPEED (mode 0), int8 percent

// [port, mode, delta] subscriptions sent after connecting.
export const SUBSCRIPTIONS = [
  [PORT_TAG, 0, 1],
  [PORT_MULTI, 1, 1],
  [PORT_SPEEDOMETER, 0, 1],
  [PORT_VOLTAGE, 0, 20],
];

const MSG_HUB_PROPERTY = 0x01;
const MSG_HUB_ACTION = 0x02;
const MSG_HUB_ALERT = 0x03;
const MSG_HUB_ATTACHED_IO = 0x04;
const MSG_GENERIC_ERROR = 0x05;
const MSG_PORT_INPUT_FORMAT_SETUP = 0x41;
const MSG_PORT_VALUE = 0x45;
const MSG_PORT_INPUT_FORMAT = 0x47;
const MSG_PORT_OUTPUT_COMMAND = 0x81;

export const PROPERTY_BATTERY = 0x06;
export const PROPERTY_PRIMARY_MAC = 0x0d; // permanent; the advertised address changes at every power-on
export const PROPERTY_SPEAKER_VOLUME = 0x12; // 0-100 %, 50 out of the box
const PROPERTY_OP_SET = 0x01;
const PROPERTY_OP_ENABLE_UPDATES = 0x02;
const PROPERTY_OP_REQUEST_UPDATE = 0x05;
const PROPERTY_OP_UPDATE = 0x06;

export const ALERT_LOW_VOLTAGE = 0x01;
const ALERT_OP_ENABLE_UPDATES = 0x01;
const ALERT_OP_REQUEST_UPDATE = 0x03;
const ALERT_OP_UPDATE = 0x04;

export const HUB_ACTION_WILL_SWITCH_OFF = 0x30;
export const HUB_ACTION_WILL_DISCONNECT = 0x31;

// What the purple (star) tile plays, as the DUPLO app names them.
export const STAR_TILE_SOUNDS = {
  default: 0, beach: 1, cafe: 2, lullaby: 3, birthday: 4, weather_change: 5, custom_sound: 6,
};

export const LIGHT_COLOURS = {
  off: 0x00, white: 0x01, green: 0x07, yellow: 0x08, light_blue: 0x09, purple: 0x0a,
  light_pink: 0x0b, red: 0x0c, red_pink: 0x0d, purple_pink: 0x0e, dark_blue: 0x0f,
};

// Codes the tile reader (port 0x33) reports, measured on 2026-12-12.
export const TILE_CODES = {
  1: 'lights', 21: 'stop', 353: 'house', 119: 'tree', 324: 'star',
  402: 'clock', 191: 'wrench', 37: 'lightning', 321: 'water',
};
export const TILE_UNKNOWN = 'unknown';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.trunc(Number(v) || 0)));

// A short frame: length, hub id 0, then the body.
function frame(...body) {
  return Uint8Array.from([body.length + 2, 0x00, ...body]);
}

/** Drive motor, -100 (full reverse) to 100 (full forward). */
export function motor(speed) {
  return frame(MSG_PORT_OUTPUT_COMMAND, PORT_MOTOR, 0x11, 0x51, 0x00, clamp(speed, -100, 100) & 0xff);
}

function multi(sub, a, b) {
  return frame(MSG_PORT_OUTPUT_COMMAND, PORT_MULTI, 0x11, 0x51, 0x01, sub, 0x01, a, b);
}

/** Front light colour, a key of LIGHT_COLOURS. */
export function light(colour) {
  if (!(colour in LIGHT_COLOURS)) throw new Error(`Unknown colour ${colour}`);
  return multi(0x04, LIGHT_COLOURS[colour], 0x00);
}

/** The horn, through the multi port as the official app does. */
export function horn() {
  return multi(0x07, 0x00, 0x00);
}

/** What the purple tile plays, a key of STAR_TILE_SOUNDS. */
export function starTileSound(name) {
  if (!(name in STAR_TILE_SOUNDS)) throw new Error(`Unknown purple tile sound ${name}`);
  return multi(0x06, STAR_TILE_SOUNDS[name], 0x00);
}

export const batteryEnableUpdates = () => frame(MSG_HUB_PROPERTY, PROPERTY_BATTERY, PROPERTY_OP_ENABLE_UPDATES);
export const batteryRequest = () => frame(MSG_HUB_PROPERTY, PROPERTY_BATTERY, PROPERTY_OP_REQUEST_UPDATE);
export const hubPropertyRequest = (prop) => frame(MSG_HUB_PROPERTY, prop, PROPERTY_OP_REQUEST_UPDATE);
export const lowVoltageAlertEnable = () => frame(MSG_HUB_ALERT, ALERT_LOW_VOLTAGE, ALERT_OP_ENABLE_UPDATES);
export const lowVoltageAlertRequest = () => frame(MSG_HUB_ALERT, ALERT_LOW_VOLTAGE, ALERT_OP_REQUEST_UPDATE);

/** How loud the train plays the horn and its tile sounds, 0-100 %. */
export function speakerVolume(level) {
  return frame(MSG_HUB_PROPERTY, PROPERTY_SPEAKER_VOLUME, PROPERTY_OP_SET, clamp(level, 0, 100));
}

/** Subscribe to value notifications for one mode of a port. */
export function inputFormatSetup(port, mode, delta = 1, notify = true) {
  const d = delta >>> 0;
  return frame(MSG_PORT_INPUT_FORMAT_SETUP, port, mode,
    d & 0xff, (d >> 8) & 0xff, (d >> 16) & 0xff, (d >>> 24) & 0xff, notify ? 1 : 0);
}

export function formatMac(bytes) {
  return bytes.length === 6
    ? [...bytes].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
    : null;
}

export const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(' ');
export const fromHex = (text) => Uint8Array.from(text.trim().split(/\s+/).map((b) => parseInt(b, 16)));

/**
 * Decode one notification frame from the hub into a plain object with a `type`:
 * battery, property, alert, attached, value, inputFormat, action, error or unknown.
 */
export function parse(input) {
  let d = input instanceof Uint8Array ? input : new Uint8Array(input.buffer ?? input);
  if (d.length >= 2 && d[0] & 0x80) {
    // Two-byte length: drop the second byte so the offsets below still hold.
    d = Uint8Array.from([d[0], ...d.subarray(2)]);
  }
  if (d.length < 3) return { type: 'unknown', raw: d };
  const kind = d[2];
  const has = (n) => d.length > n;
  if (kind === MSG_HUB_PROPERTY && has(5) && d[4] === PROPERTY_OP_UPDATE) {
    if (d[3] === PROPERTY_BATTERY) return { type: 'battery', percent: d[5] };
    return { type: 'property', prop: d[3], value: d.slice(5) };
  }
  if (kind === MSG_HUB_ALERT && has(5) && d[4] === ALERT_OP_UPDATE) {
    return { type: 'alert', alert: d[3], active: d[5] !== 0 };
  }
  if (kind === MSG_HUB_ATTACHED_IO && has(4)) {
    const deviceType = d[4] !== 0 && d.length >= 7 ? d[5] | (d[6] << 8) : null;
    return { type: 'attached', port: d[3], event: d[4], deviceType };
  }
  if (kind === MSG_PORT_VALUE && has(3)) return { type: 'value', port: d[3], raw: d.slice(4) };
  if (kind === MSG_PORT_INPUT_FORMAT && has(9)) {
    // The hub's confirmation of a subscription.
    const delta = (d[5] | (d[6] << 8) | (d[7] << 16) | (d[8] << 24)) >>> 0;
    return { type: 'inputFormat', port: d[3], mode: d[4], delta, notify: d[9] !== 0 };
  }
  if (kind === MSG_HUB_ACTION && has(3)) return { type: 'action', action: d[3] };
  if (kind === MSG_GENERIC_ERROR && has(4)) return { type: 'error', command: d[3], code: d[4] };
  return { type: 'unknown', kind, raw: d };
}

/** First dataset of a port value as a little-endian unsigned integer. */
export function decodeUnsigned(raw) {
  if (!raw.length) return null;
  const size = raw.length >= 4 ? 4 : raw.length >= 2 ? 2 : 1;
  let v = 0;
  for (let i = size - 1; i >= 0; i -= 1) v = v * 256 + raw[i];
  return v;
}

/** First dataset of a port value as a little-endian signed integer. */
export function decodeSigned(raw) {
  const v = decodeUnsigned(raw);
  if (v === null) return null;
  const size = raw.length >= 4 ? 4 : raw.length >= 2 ? 2 : 1;
  const half = 2 ** (8 * size - 1);
  return v >= half ? v - 2 * half : v;
}

/** The purple tile's sound from an EVENTS value on port 0x34, e.g. 02 a0 06 00. */
export function starTileEvent(raw) {
  if (raw.length >= 3 && raw[0] === 0x02 && raw[1] === 0xa0) {
    return Object.keys(STAR_TILE_SOUNDS).find((k) => STAR_TILE_SOUNDS[k] === raw[2]) ?? null;
  }
  return null;
}

/** The hub's own motor power from an EVENTS value on port 0x34: 01 a0 <100 + power>. */
export function motorEvent(raw) {
  if (raw.length >= 4 && raw[0] === 0x01 && raw[1] === 0xa0) return (raw[2] | (raw[3] << 8)) - 100;
  return null;
}

/**
 * Turns tile-reader values into one event per tile. The reader holds the last
 * code and reports only when it changes, so the same tile twice gives one event.
 */
export class TileTracker {
  constructor() { this.last = undefined; }

  /** The tile's name when a new tile is read, else null. */
  update(code) {
    if (code === this.last) return null;
    this.last = code;
    if (!code) return null;
    return TILE_CODES[code] ?? TILE_UNKNOWN;
  }
}
