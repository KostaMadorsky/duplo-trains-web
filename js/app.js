// The page: adds trains over Web Bluetooth, shows a cab for each and brings
// back the trains this browser already knows.

import { SERVICE_UUID, LEGO_MANUFACTURER_ID } from './protocol.js';
import { Store } from './store.js';
import { Train, SavedDevice, describe } from './train.js';
import './cab.js';
import { openTrains } from './sheet.js';

const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');

const $ = (s) => document.querySelector(s);
const cabs = $('#cabs');
const trains = new Map(); // device id -> Train
window.duploTrains = trains; // for poking at frames from the console: [...duploTrains.values()][0].frames

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const store = new Store(DEMO ? memory() : localStorage);

function say(text, error = false) {
  const el = $('#message');
  el.textContent = text || '';
  el.hidden = !text;
  el.classList.toggle('error', error);
}

function refresh() {
  const empty = trains.size === 0;
  $('#empty').hidden = !empty;
  cabs.hidden = empty;
  keepAwake();
}

function addTrain(device, { connect = true } = {}) {
  let train = trains.get(device.id);
  if (!train) {
    train = new Train(device, store);
    trains.set(device.id, train);
    train.addEventListener('change', keepAwake);
    train.addEventListener('identified', () => mergeDuplicate(train));
    train.addEventListener('pick', () => pickTrain());
    const cab = document.createElement('duplo-cab');
    cab.dataset.id = device.id;
    cab.train = train;
    cabs.append(cab);
  }
  refresh();
  if (train.hubMac) mergeDuplicate(train);
  if (connect && train.keepConnected) train.connect().catch(() => {});
  return train;
}

const cabFor = (train) => cabs.querySelector(`duplo-cab[data-id="${CSS.escape(train.id)}"]`);

// Points at a train's cab: scrolls to it and makes it glow for a moment.
function highlight(train) {
  const cab = cabFor(train);
  if (!cab) return;
  cab.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  cab.classList.remove('flash');
  void cab.offsetWidth; // restart the animation
  cab.classList.add('flash');
}

const OTHER_TRAIN_HINT = 'To add another train, wake it, turn off Home Assistant control for it and close the LEGO app, '
  + "then press Trains → Choose train again. A train that's already connected may still be listed: pick the other DUPLO Train.";

// The same train can come back under a new browser device id (a browser that
// forgot it, or a train it couldn't recognise). Once it says who it is, keep
// one cab for it: the one that's connected.
function mergeDuplicate(train) {
  if (!trains.has(train.id)) return;
  const twin = [...trains.values()].find((t) => t !== train && t.hubMac && t.hubMac === train.hubMac);
  if (!twin) return;
  // Keep a train the browser can reach over a saved one, and a connected one over the other.
  const rank = (t) => (t.needsPick ? 0 : 2) + (t.connected ? 1 : 0);
  const [keep, drop] = rank(train) >= rank(twin) ? [train, twin] : [twin, train];
  const keepCab = cabFor(keep), dropCab = cabFor(drop);
  if (keepCab && dropCab) dropCab.before(keepCab); // the train keeps its place on the page
  drop.dispose();
  trains.delete(drop.id);
  dropCab?.remove();
  refresh();
  // A saved train being picked again is what's expected; a real duplicate gets explained.
  if (!drop.needsPick) {
    say(`That's ${keep.name}, which was already here. ${OTHER_TRAIN_HINT}`);
    highlight(keep);
  }
}

async function forgetTrain(train) {
  train.dispose();
  trains.delete(train.id);
  cabs.querySelector(`duplo-cab[data-id="${CSS.escape(train.id)}"]`)?.remove();
  store.forget(train.id, train.hubMac);
  try { await train.device.forget?.(); } catch { /* not supported */ }
  refresh();
}

async function pickTrain() {
  say('');
  let train = null;
  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [
        { services: [SERVICE_UUID] },
        { manufacturerData: [{ companyIdentifier: LEGO_MANUFACTURER_ID }] },
      ],
      optionalServices: [SERVICE_UUID],
    });
    const known = trains.get(device.id);
    if (known) {
      // The chooser can't hide or label the trains already here, so say which one this is.
      say(`That's ${known.name}, which is already here${known.connected ? ' and connected' : ''}. ${OTHER_TRAIN_HINT}`);
      highlight(known);
      if (!known.connected) await known.reconnect();
      return;
    }
    train = addTrain(device, { connect: false });
    await train.reconnect();
  } catch (err) {
    if (err?.name === 'NotFoundError') return; // the picker was closed
    // The train's cab walks through pairing; point at it rather than repeat it here.
    if (train?.pairingFailed) { highlight(train); return; }
    const why = describe(err);
    say(`Couldn't connect: ${/[.?!]$/.test(why) ? why : `${why}.`}`, true);
  }
}

// Your trains: connect the ones here, or add another (pairing steps, then the browser's chooser).
function showTrains() {
  openTrains({
    trains: trains.values(),
    // A click is what lets a saved train open the browser's chooser, so connect straight away.
    connect: (train) => { highlight(train); train.reconnect().catch(() => {}); },
    add: pickTrain,
    everPaired: store.everPaired(),
  });
}

// The screen stays on while a train is connected, so a tablet doesn't sleep mid-ride.
let wakeLock = null;
async function keepAwake() {
  const want = [...trains.values()].some((t) => t.connected) && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* not allowed right now */ }
}
document.addEventListener('visibilitychange', keepAwake);

// Bluetooth support: what this browser can do, and what to use instead.
function unsupportedReason() {
  if (DEMO) return null;
  if (!window.isSecureContext) return 'Bluetooth only works on a secure (https) page.';
  if (navigator.bluetooth) return null;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'Safari on iPhone and iPad can’t use Bluetooth. Open this page in the free Bluefy browser from the App Store.';
  }
  if (/Firefox/.test(ua)) return 'Firefox can’t use Bluetooth. Open this page in Chrome or Edge.';
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return 'Safari can’t use Bluetooth. Open this page in Chrome or Edge.';
  return 'This browser can’t use Bluetooth. Open this page in Chrome or Edge. On Linux, turn on chrome://flags/#enable-web-bluetooth.';
}

async function start() {
  cabs.addEventListener('forget', (ev) => forgetTrain(ev.detail.train));
  for (const b of document.querySelectorAll('.add')) b.addEventListener('click', showTrains);

  const reason = unsupportedReason();
  if (reason) {
    $('#unsupported').hidden = false;
    $('#unsupported-text').textContent = reason;
    for (const b of document.querySelectorAll('.add')) b.disabled = true;
  }

  if (DEMO) {
    document.body.classList.add('demo');
    const { demoDevices } = await import('./demo.js');
    const devices = demoDevices();
    store.updateTrain('mac:40:F3:B0:1A:D8:F6', { name: 'Yellow train', colour: 'yellow', light: 'white',
      tiles: [[Date.now() - 600000, 'house'], [Date.now() - 420000, 'tree'], [Date.now() - 300000, 'star'], [Date.now() - 95000, 'water'], [Date.now() - 12000, 'lightning']] });
    store.updateTrain('mac:40:15:17:43:70:EB', { name: 'Red train', colour: 'red', battery: 31 });
    store.data.macs['demo-yellow'] = '40:F3:B0:1A:D8:F6';
    store.data.macs['demo-red'] = '40:15:17:43:70:EB';
    for (const d of devices) addTrain(d);
    $('#wake-demo').addEventListener('click', () => devices[1].wake());
    if (params.get('demo') === 'driving') {
      setTimeout(() => trains.get('demo-yellow')?.setSpeed(45), 1200);
    }
  } else {
    // The trains added before, with what was saved for them. Chrome needs each one
    // picked again after a reload, unless it gives the devices back (getDevices).
    for (const mac of store.addedMacs()) addTrain(new SavedDevice(mac), { connect: false });
    if (navigator.bluetooth?.getDevices) {
      try {
        for (const device of await navigator.bluetooth.getDevices()) addTrain(device);
      } catch { /* not allowed */ }
    }
  }
  refresh();

  if ('serviceWorker' in navigator && !DEMO && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

start();
