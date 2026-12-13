// "Your trains": the page's own screen for connecting trains and adding new
// ones. The browser's Bluetooth chooser can't be replaced (a page may only
// use a device the person picked there) and a page can't see which devices
// the system has paired, so this screen comes first and the chooser last.

import { TINTS } from './cab.js';

// How to pair a train with each kind of device. Only Windows has been tried
// with real trains (2026-12-13); the others are marked untested.
export const PAIRING = {
  windows: {
    name: 'Windows',
    here: 'this PC',
    steps: [
      'Switch the train off (all of them, if you have several), so you know which one shows up.',
      'Open <b>Settings → Bluetooth &amp; devices → Add device</b> and choose <b>Bluetooth</b>.',
      'While Windows searches, switch one train on.',
      'Choose <b>DUPLO Train</b>. Not there? Press <b>Show all devices</b>.',
      'The train beeps once and Windows says it’s connected: press <b>Done</b>. Later it shows as <i>Not connected</i> under Other devices; that’s fine.',
    ],
  },
  android: {
    name: 'Android',
    here: 'this phone or tablet',
    untested: true,
    steps: [
      'Open <b>Settings → Connected devices → Pair new device</b>.',
      'Wake the train with the button on its bottom.',
      'Tap <b>DUPLO Train</b> and accept the pairing request.',
    ],
  },
  mac: {
    name: 'Mac',
    here: 'this Mac',
    untested: true,
    steps: [
      'A Mac can’t pair these trains in System Settings. It asks while connecting instead.',
      'Use Chrome or Edge. When you connect, accept the <b>Bluetooth Pairing Request</b> if one appears.',
    ],
  },
  ios: {
    name: 'iPhone and iPad',
    here: 'this iPhone or iPad',
    untested: true,
    steps: [
      'Safari can’t use Bluetooth: open this page in the free <a href="https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055" rel="noopener">Bluefy</a> browser.',
      'There’s no way to pair these trains in Settings. When you connect, tap <b>Pair</b> on the pairing request if one appears.',
    ],
  },
  chromeos: {
    name: 'Chromebook',
    here: 'this Chromebook',
    untested: true,
    steps: [
      'Open <b>Settings → Bluetooth → Pair new device</b>.',
      'Wake the train with the button on its bottom, then choose <b>DUPLO Train</b>.',
    ],
  },
};

export function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/CrOS/.test(ua)) return 'chromeos';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  return 'windows';
}

const steps = (key) => {
  const p = PAIRING[key];
  return `<ol class="pair-steps">${p.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    ${p.untested ? '<p class="untested">Not tried with these trains yet.</p>' : ''}`;
};

/** The pairing instructions: this device's first, the others folded away. */
export function pairingHelp() {
  const here = platform();
  const others = Object.keys(PAIRING).filter((k) => k !== here);
  return `<div class="pair-here"><div class="pair-on">On ${PAIRING[here].here}</div>${steps(here)}</div>
    <details class="pair-others"><summary>On another device</summary>
      ${others.map((k) => `<div class="pair-other"><div class="pair-on">${PAIRING[k].name}</div>${steps(k)}</div>`).join('')}
    </details>`;
}

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function status(t) {
  if (t.connected) return ['Connected', 'ok'];
  if (t.state === 'connecting') return ['Connecting…', 'busy'];
  if (t.pairingFailed) return ['Needs pairing', 'warn'];
  return ['Not connected', ''];
}

/**
 * Opens the screen. trains: the page's trains. connect(train) and add() do the
 * work; everPaired says whether a train has ever connected in this browser,
 * which folds the pairing steps away.
 */
export function openTrains({ trains, connect, add, everPaired }) {
  const dialog = document.getElementById('trains');
  const list = [...trains];
  const rows = list.map((t, i) => {
    const [text, cls] = status(t);
    const [roofA, roofB] = TINTS[t.colour] || TINTS.none;
    return `<li class="train-row">
      <span class="swatch" style="background: linear-gradient(${roofA}, ${roofB})"></span>
      <span class="train-text"><span class="train-name">${esc(t.name)}</span>
        <span class="train-status ${cls}">${text}</span></span>
      <button class="row-connect" data-i="${i}" ${t.connected || t.state === 'connecting' ? 'hidden' : ''}>Connect</button>
    </li>`;
  }).join('');
  dialog.querySelector('.trains-list').innerHTML = rows;
  dialog.querySelector('.your-trains').hidden = !list.length;
  dialog.querySelector('.add-title').textContent = list.length ? 'Add another train' : 'Add a train';
  const help = dialog.querySelector('.pairing');
  help.innerHTML = everPaired
    ? `<details class="pair-fold"><summary>New train? Pair it with this device first</summary>${pairingHelp()}</details>`
    : `<div class="step"><span class="step-n">1</span><div><b>Pair the train with this device.</b> Once per train, on each device.</div></div>${pairingHelp()}`;
  dialog.querySelector('.choose-step').classList.toggle('numbered', !everPaired);
  dialog.querySelector('.trains-list').onclick = (ev) => {
    const b = ev.target.closest('.row-connect');
    if (!b) return;
    dialog.close();
    connect(list[Number(b.dataset.i)]);
  };
  dialog.querySelector('.choose').onclick = () => { dialog.close(); add(); };
  if (!dialog.open) dialog.showModal();
}
