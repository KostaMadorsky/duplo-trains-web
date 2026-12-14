// Frames match the Home Assistant integration's protocol.py and the captures
// from a real hub. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../js/protocol.js';
import { Store } from '../js/store.js';

const h = (t) => p.fromHex(t);

test('motor', () => {
  assert.deepEqual(p.motor(50), h('08 00 81 32 11 51 00 32'));
  assert.deepEqual(p.motor(-50), h('08 00 81 32 11 51 00 ce'));
  assert.deepEqual(p.motor(0), h('08 00 81 32 11 51 00 00'));
  assert.deepEqual(p.motor(100), h('08 00 81 32 11 51 00 64'));
  assert.deepEqual(p.motor(-100), h('08 00 81 32 11 51 00 9c'));
  assert.deepEqual(p.motor(150), p.motor(100));
  assert.deepEqual(p.motor(-150), p.motor(-100));
});

test('light, horn and purple tile', () => {
  assert.deepEqual(p.light('white'), h('0b 00 81 34 11 51 01 04 01 01 00'));
  assert.deepEqual(p.light('red'), h('0b 00 81 34 11 51 01 04 01 0c 00'));
  assert.deepEqual(p.light('off'), h('0b 00 81 34 11 51 01 04 01 00 00'));
  assert.deepEqual(p.horn(), h('0b 00 81 34 11 51 01 07 01 00 00'));
  assert.deepEqual(p.starTileSound('custom_sound'), h('0b 00 81 34 11 51 01 06 01 06 00'));
  assert.deepEqual(p.starTileSound('default'), h('0b 00 81 34 11 51 01 06 01 00 00'));
  assert.throws(() => p.light('rainbow'));
});

test('hub requests', () => {
  assert.deepEqual(p.batteryRequest(), h('05 00 01 06 05'));
  assert.deepEqual(p.batteryEnableUpdates(), h('05 00 01 06 02'));
  assert.deepEqual(p.lowVoltageAlertEnable(), h('05 00 03 01 01'));
  assert.deepEqual(p.lowVoltageAlertRequest(), h('05 00 03 01 03'));
  assert.deepEqual(p.hubPropertyRequest(p.PROPERTY_PRIMARY_MAC), h('05 00 01 0d 05'));
  assert.deepEqual(p.inputFormatSetup(0x36, 0), h('0a 00 41 36 00 01 00 00 00 01'));
  assert.deepEqual(p.inputFormatSetup(0x35, 0, 20), h('0a 00 41 35 00 14 00 00 00 01'));
});

test('speaker volume', () => {
  assert.deepEqual(p.speakerVolume(100), h('06 00 01 12 01 64'));
  assert.deepEqual(p.speakerVolume(150), h('06 00 01 12 01 64'));
  assert.deepEqual(p.speakerVolume(-5), h('06 00 01 12 01 00'));
  const reply = p.parse(h('06 00 01 12 06 32'));
  assert.equal(reply.type, 'property');
  assert.equal(reply.prop, p.PROPERTY_SPEAKER_VOLUME);
  assert.equal(reply.value[0], 50);
});

test('primary mac, captured from the yellow train', () => {
  const msg = p.parse(h('0b 00 01 0d 06 40 f3 b0 1a d8 f6'));
  assert.equal(msg.type, 'property');
  assert.equal(p.formatMac(msg.value), '40:F3:B0:1A:D8:F6');
  assert.equal(p.formatMac(Uint8Array.of(1, 2)), null);
});

test('battery, alert, attached and errors', () => {
  assert.deepEqual(p.parse(h('06 00 01 06 06 4e')), { type: 'battery', percent: 78 });
  assert.deepEqual(p.parse(h('06 00 03 01 04 ff')), { type: 'alert', alert: 1, active: true });
  assert.deepEqual(p.parse(h('0f 00 04 32 01 29 00 00 00 00 10 00 00 00 10')),
    { type: 'attached', port: 0x32, event: 1, deviceType: 0x29 });
  assert.deepEqual(p.parse(h('05 00 05 81 06')), { type: 'error', command: 0x81, code: 6 });
  assert.deepEqual(p.parse(h('04 00 02 30')), { type: 'action', action: 0x30 });
  assert.equal(p.parse(h('03 00')).type, 'unknown');
});

test('port values', () => {
  const tile = p.parse(h('06 00 45 33 44 01'));
  assert.equal(tile.port, p.PORT_TAG);
  assert.equal(p.decodeUnsigned(tile.raw), 324);
  const speed = p.parse(h('05 00 45 36 ce'));
  assert.equal(p.decodeSigned(speed.raw.subarray(0, 1)), -50);
  const volts = p.parse(h('06 00 45 35 1c 12'));
  assert.equal(p.decodeUnsigned(volts.raw.subarray(0, 2)), 4636);
  assert.equal(p.decodeUnsigned(new Uint8Array()), null);
});

test('events on the multi port', () => {
  assert.equal(p.motorEvent(h('01 a0 a9 00')), 69);
  assert.equal(p.motorEvent(h('01 a0 64 00')), 0);
  assert.equal(p.motorEvent(h('01 a0 1f 00')), -69);
  assert.equal(p.motorEvent(h('02 a0 03 00')), null);
  assert.equal(p.starTileEvent(h('02 a0 03 00')), 'lullaby');
  assert.equal(p.starTileEvent(h('01 a0 64 00')), null);
});

test('subscription confirmations', () => {
  assert.deepEqual(p.parse(h('0a 00 47 36 00 01 00 00 00 01')),
    { type: 'inputFormat', port: 0x36, mode: 0, delta: 1, notify: true });
  assert.deepEqual(p.parse(h('0a 00 47 35 00 14 00 00 00 01')),
    { type: 'inputFormat', port: 0x35, mode: 0, delta: 20, notify: true });
});

test('two-byte length frames', () => {
  assert.deepEqual(p.parse(h('86 00 00 01 06 06 4e')), { type: 'battery', percent: 78 });
});

test('tile tracker gives one event per tile', () => {
  const t = new p.TileTracker();
  assert.equal(t.update(0), null);
  assert.equal(t.update(324), 'star');
  assert.equal(t.update(324), null);
  assert.equal(t.update(21), 'stop');
  assert.equal(t.update(999), 'unknown');
  assert.equal(t.update(21), 'stop');
});

test('store moves settings to the hub address', () => {
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const s = new Store(storage);
  s.updateTrain('mac:AA', { name: 'Yellow', tiles: [[1, 'star']] });
  s.updateTrain('id:dev1', { battery: 50, tiles: [[2, 'stop']] });
  s.linkMac('dev1', 'AA', s.train('id:dev1'));
  assert.equal(s.macFor('dev1'), 'AA');
  assert.deepEqual(s.train('mac:AA'), { battery: 50, name: 'Yellow', tiles: [[1, 'star'], [2, 'stop']] });
  assert.deepEqual(s.train('id:dev1'), {});
  const again = new Store(storage);
  assert.equal(again.train('mac:AA').name, 'Yellow');
});

test('store remembers which trains are on the page', () => {
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  // Saved by version 1, which didn't mark trains as added.
  m.set('duplo-trains.v1', JSON.stringify({ trains: { 'mac:AA': { name: 'Yellow', tiles: [[1, 'star']] }, 'id:x': {} }, macs: {} }));
  const s = new Store(storage);
  assert.deepEqual(s.addedMacs(), ['AA']);
  s.updateTrain('mac:BB', { name: 'Red', added: true });
  assert.deepEqual(s.addedMacs().sort(), ['AA', 'BB']);
  s.forget('dev1', 'AA');
  const again = new Store(storage);
  assert.deepEqual(again.addedMacs(), ['BB']);
  assert.equal(again.train('mac:AA').name, 'Yellow'); // kept for next time
});
