import { TRAIN_COLOURS } from './train.js';

// The train cab: one per train. Ported from the duplo_train integration's
// Lovelace card, driving a Train (train.js) instead of Home Assistant entities.

const LIGHTS = {
  off: '#3a3f47', white: '#ffffff', green: '#3ddc63', yellow: '#ffd21f',
  light_blue: '#7fd8ff', dark_blue: '#3d6bff', purple: '#9b5cf6', purple_pink: '#d65db1',
  light_pink: '#ffb3c7', red_pink: '#ff4f81', red: '#ff3030',
};
const TILES = {
  lights: ['Lights', '#f4f3f0', '#1f3a6e', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z'],
  stop: ['Stop', '#c8102e', '#fff', 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM5.6 18.4L18.4 5.6'],
  house: ['House', '#f07f7a', '#fff', 'M4 11l8-7 8 7v9H4zM10 14h4v4h-4z'],
  tree: ['Tree', '#9bcb3c', '#fff', 'M12 21v-8M8 13l4-3M12 3a5 5 0 0 0-4.8 6.4A4 4 0 0 0 9 17h6a4 4 0 0 0 1.8-7.6A5 5 0 0 0 12 3z'],
  star: ['Star', '#8467f2', '#fff', 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z'],
  clock: ['Clock', '#e8573a', '#fff', 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5h4'],
  wrench: ['Wrench', '#f6b21b', '#fff', 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z'],
  lightning: ['Lightning', '#2f9a4f', '#fff', 'M13 2L4 14h7l-1 8 9-12h-7z'],
  water: ['Water', '#1e86e0', '#fff', 'M12 3c3.5 4.5 6 7.7 6 11a6 6 0 0 1-12 0c0-3.3 2.5-6.5 6-11z'],
  unknown: ['Unknown', '#5b616b', '#fff', 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5'],
};
// What the purple tile can play, in the order of the DUPLO app: key, name, icon (stroked, 24×24).
const STAR_SOUNDS = [
  ['default', 'Default', 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z'],
  ['beach', 'Beach', 'M3 15c3.5-1 4-9 10.5-9.5 3-.2 5 1.6 5.2 3.6-1.8-1.2-4-.6-4.5 1.2-.5 2 1.4 3.4 3.3 3M3 19c1.5 0 2-1 3.5-1s2 1 3.5 1 2-1 3.5-1 2 1 3.5 1 2-1 3.5-1'],
  ['cafe', 'Café', 'M5 9h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5v2.5M12 3.5v2.5'],
  ['lullaby', 'Lullaby', 'M15 4a8 8 0 1 0 5 12A7 7 0 0 1 15 4z'],
  ['birthday', 'Birthday', 'M4 13h16v7H4zM4 16.5c2 1.5 4-1.5 6 0s4-1.5 6 0 3 0 4-.5M12 13V9.5M12 7a1.2 1.2 0 0 0 0-3'],
  ['weather_change', 'Weather change', 'M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.6 1.5A3.3 3.3 0 0 1 17 15zM9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5'],
  ['custom_sound', 'My sound', 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4'],
];
const STEP = 5;          // throttle and step-button increment, %
// The lever's dead zone: the first DEAD_ZONE % of its travel either side of the centre
// means stop, so a brush of the lever doesn't jerk a stopped train. Beyond it the rest of
// the travel covers the speeds from 5 % up, and the lever springs back to the centre when
// let go inside the zone.
const DEAD_ZONE = 10;
const toSpeed = (pos) => Math.abs(pos) <= DEAD_ZONE ? 0
  : Math.sign(pos) * Math.max(STEP, Math.round((Math.abs(pos) - DEAD_ZONE) * 100 / (100 - DEAD_ZONE) / STEP) * STEP);
const toLever = (speed) => speed === 0 ? 0
  : Math.sign(speed) * Math.round(Math.abs(speed) * (100 - DEAD_ZONE) / 100 + DEAD_ZONE);
const SEND_MS = 200;     // at most one speed command per this while dragging
const HOLD_MS = 1500;    // ignore the train's reports this long after a local change

// The train's colour: roof and number plate (top, bottom, text, highlight, shadow) and a
// faint wash over the top of the card. "none" is plain grey. Same values as the HA card.
export const TINTS = {
  none: ['#a3aab4', '#7f8792', '#c9ced5', '#a0a7b1', '#22262c', '#e4e7eb', '#737a84', 'rgba(0,0,0,0)'],
  yellow: ['#ffd84a', '#f2bd17', '#d9b56a', '#b88f3e', '#3a2a0c', '#f3dca4', '#8c6a2a', 'rgba(255,210,31,.12)'],
  green: ['#5ce383', '#2fb556', '#6cd68a', '#35a457', '#0c2a15', '#b2f0c3', '#22753b', 'rgba(61,220,99,.11)'],
  red: ['#ff6a5e', '#de3326', '#f06a5f', '#c43a2d', '#ffffff', '#ffaba3', '#8f251c', 'rgba(255,72,56,.12)'],
  blue: ['#5d9bff', '#2c66dc', '#6a9ef2', '#3468c8', '#ffffff', '#b3cdfa', '#244a92', 'rgba(70,130,255,.13)'],
  orange: ['#ffad55', '#f08219', '#f5ac62', '#d2802f', '#2e1604', '#fbd4ab', '#94561c', 'rgba(255,150,50,.12)'],
  purple: ['#b18bff', '#7f52e6', '#ac8cf2', '#7756d0', '#ffffff', '#d8c8fb', '#533a99', 'rgba(150,100,255,.13)'],
  pink: ['#ffa6c9', '#f06d9f', '#f6a7c6', '#d76b93', '#3a0d1e', '#fbd2e2', '#9c4566', 'rgba(255,120,170,.12)'],
};
const TINT_STYLE = Object.entries(TINTS).map(([name, [ra, rb, pa, pb, ink, hi, lo, wash]]) =>
  `[data-tint="${name}"] { --roof-a: ${ra}; --roof-b: ${rb}; --plate-a: ${pa}; --plate-b: ${pb};
    --plate-ink: ${ink}; --plate-hi: ${hi}; --plate-lo: ${lo}; --wash: ${wash}; }`).join('\n');

const STYLE = `
  ${TINT_STYLE}
  :host { display: block; }
  .card { overflow: hidden; background: linear-gradient(var(--wash), rgba(0,0,0,0) 320px), #1b2027;
    color: #e9e6df; border-radius: 18px;
    box-shadow: 0 10px 30px rgba(0,0,0,.35); font-family: Inter, system-ui, sans-serif; }
  .roof { background: linear-gradient(var(--roof-a), var(--roof-b)); height: 14px; }
  .head { display: flex; align-items: center; gap: 12px; padding: 14px 18px 10px; }
  .plate { flex: 1; min-width: 0; background: linear-gradient(var(--plate-a), var(--plate-b)); color: var(--plate-ink); text-align: left;
    border-radius: 8px; padding: 6px 12px; font-weight: 700; font-size: 15px; letter-spacing: .5px;
    box-shadow: inset 0 1px 0 var(--plate-hi), inset 0 -2px 0 var(--plate-lo);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lamps { display: flex; gap: 10px; align-items: center; font-size: 11px; color: #a9b0ba; }
  .lamp { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 44px; }
  .led { width: 14px; height: 14px; border-radius: 50%; background: #3a3f47;
    box-shadow: inset 0 -2px 3px rgba(0,0,0,.5); }
  .led.on.green { background: #3ddc63; box-shadow: 0 0 10px #3ddc63; }
  .led.on.amber { background: #ffb020; box-shadow: 0 0 10px #ffb020; }
  .led.on.red { background: #ff3b30; box-shadow: 0 0 10px #ff3b30; }
  .led.blink { animation: blink 1s steps(2, start) infinite; }
  @keyframes blink { to { visibility: hidden; } }
  .console { display: grid; grid-template-columns: minmax(0, 1fr) 128px; gap: 14px; padding: 4px 18px 14px; }
  .left { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .dial { background: radial-gradient(circle at 50% 70%, #2b323c, #15191f); border-radius: 14px;
    padding: 8px 8px 4px; box-shadow: inset 0 2px 8px rgba(0,0,0,.6);
    display: flex; flex-direction: column; justify-content: center; flex: 1; }
  .dial svg { width: 100%; height: auto; display: block; }
  .readout { display: flex; justify-content: center; gap: 14px; flex-wrap: wrap; padding-bottom: 6px;
    font: 600 13px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #9fe6b0; }
  .readout span { white-space: nowrap; }
  .throttle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
    background: #14181d; border-radius: 14px; padding: 10px 0; box-shadow: inset 0 2px 8px rgba(0,0,0,.6); }
  .step { width: 100px; height: 60px; border-radius: 16px; font-size: 26px; font-weight: 800; line-height: 1;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
  .step small { font-size: 10px; letter-spacing: 1px; }
  .step.up { background: linear-gradient(#3ddc63, #23964a); color: #062b12; box-shadow: 0 3px 0 #145c2c; }
  .step.down { background: linear-gradient(#ff9a6c, #d8612f); color: #3a1300; box-shadow: 0 3px 0 #7d3514; }
  .step:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 rgba(0,0,0,.6); }
  .slot { position: relative; height: 272px; width: 84px; display: flex; justify-content: center; }
  .slot::before { content: ''; position: absolute; top: 6px; bottom: 6px; left: 50%; width: 12px;
    margin-left: -6px; border-radius: 5px; background: #07090b; box-shadow: inset 0 1px 3px #000; }
  .slot::after { content: ''; position: absolute; left: 4px; right: 4px; top: 50%; height: 2px; background: #59606b; }
  input.lever { -webkit-appearance: none; appearance: none; writing-mode: vertical-lr; direction: rtl;
    width: 84px; height: 272px; margin: 0; background: transparent; position: relative; z-index: 1; cursor: grab;
    touch-action: none; }
  input.lever::-webkit-slider-runnable-track { background: transparent; width: 84px; }
  input.lever::-moz-range-track { background: transparent; }
  /* Throttle handle: a steel grip with ridges and a yellow index line, shaded like a cylinder. */
  input.lever::-webkit-slider-thumb { -webkit-appearance: none; width: 84px; height: 60px; border-radius: 16px;
    border: 2px solid #101317; box-sizing: border-box; background: var(--grip);
    box-shadow: 0 5px 0 #0b0d10, 0 8px 14px rgba(0,0,0,.7), inset 0 2px 0 rgba(255,255,255,.55); }
  input.lever::-moz-range-thumb { width: 84px; height: 60px; border-radius: 16px; border: 2px solid #101317;
    box-sizing: border-box; background: var(--grip); box-shadow: 0 5px 0 #0b0d10, 0 8px 14px rgba(0,0,0,.7); }
  input.lever {
    --grip:
      linear-gradient(to bottom, transparent 44%, #111 44%, #111 46%, #ffd21f 46%, #ffd21f 54%, #111 54%, #111 56%, transparent 56%),
      repeating-linear-gradient(to bottom, rgba(255,255,255,.35) 0 2px, rgba(0,0,0,.28) 2px 6px),
      linear-gradient(to right, #2c3138 0%, #7d8792 14%, #dfe4ea 38%, #f7f9fb 48%, #b4bcc6 64%, #59626d 86%, #23272d 100%);
  }
  input.lever:active { cursor: grabbing; }
  input.lever:disabled { cursor: not-allowed; --grip:
      linear-gradient(to bottom, transparent 46%, #6b5a1c 46%, #6b5a1c 54%, transparent 54%),
      repeating-linear-gradient(to bottom, rgba(255,255,255,.12) 0 2px, rgba(0,0,0,.25) 2px 6px),
      linear-gradient(to right, #262a30, #4d545d 45%, #2a2e34); }
  button { font: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:disabled { cursor: not-allowed; opacity: .45; }
  .big { height: 64px; border-radius: 32px; font-weight: 800; font-size: 17px; letter-spacing: 1px;
    display: flex; align-items: center; justify-content: center; gap: 8px; }
  .big svg { width: 24px; height: 24px; flex: none; }
  .stop { background: radial-gradient(circle at 50% 35%, #ff5a4f, #b3140c); color: #fff;
    box-shadow: 0 4px 0 #6d0b06, 0 6px 12px rgba(0,0,0,.5); }
  .horn { background: radial-gradient(circle at 50% 35%, #ffe066, #d9a400); color: #3a2a00;
    box-shadow: 0 4px 0 #8a6800, 0 6px 12px rgba(0,0,0,.5); }
  .big:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0,0,0,.6); }
  .section { padding: 0 18px 14px; }
  .section[hidden] { display: none; }
  .title { font-size: 11px; font-weight: 700; letter-spacing: 1px; color: #a9b0ba; margin-bottom: 8px; }
  .colours-wrap { container-type: inline-size; }
  .colours { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; justify-items: center; }
  @container (min-width: 470px) { .colours { grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 6px; } }
  .colour { width: 100%; max-width: 52px; aspect-ratio: 1; padding: 0; border-radius: 50%; border: 3px solid #2b313a; background: var(--c);
    box-shadow: inset 0 -4px 6px rgba(0,0,0,.35); }
  .colour.selected { border-color: #ffd84a; box-shadow: 0 0 12px var(--c), inset 0 -4px 6px rgba(0,0,0,.35); }
  .colour.off { background: repeating-linear-gradient(45deg, #3a3f47 0 6px, #2b3038 6px 12px); }
  .info { display: grid; grid-template-columns: minmax(186px, 1fr) minmax(0, 1fr); gap: 12px; padding: 0 18px 14px; }
  .panel { background: #14181d; border-radius: 14px; padding: 12px; box-sizing: border-box;
    box-shadow: inset 0 2px 8px rgba(0,0,0,.6); }
  .battery { display: flex; flex-direction: column; gap: 10px; }
  .cell { height: 30px; margin-right: 6px; border: 2px solid #59606b; border-radius: 5px; padding: 2px; position: relative; }
  .cell::after { content: ''; position: absolute; right: -8px; top: 8px; width: 5px; height: 12px;
    background: #59606b; border-radius: 0 2px 2px 0; }
  .charge { height: 100%; border-radius: 2px; background: #3ddc63; width: 0; }
  .big-number { font: 700 24px/1 ui-monospace, Menlo, Consolas, monospace; }
  .sub { font-size: 12px; color: #a9b0ba; margin-top: 8px; }
  .tiles-panel { container-type: inline-size; }
  .tiles { display: flex; align-items: center; justify-content: center; gap: 8px; }
  @container (max-width: 154px) { .history .pill:first-child { display: none; } }
  .history { display: flex; justify-content: flex-end; align-items: center; gap: 5px; min-width: 0; overflow: hidden; }
  .pill { width: 22px; height: 50px; border-radius: 10px; display: flex; align-items: flex-end;
    justify-content: center; padding-bottom: 6px; box-sizing: border-box; flex: none; background: #2b313a; }
  .pill svg { width: 14px; height: 14px; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .history .pill { opacity: .8; }
  .history .pill.empty { opacity: .35; }
  .pill.latest { width: 40px; height: 80px; border-radius: 16px; padding-bottom: 10px;
    box-shadow: 0 0 0 3px #ffd84a, 0 0 16px rgba(255,216,74,.45); margin: 3px 3px 3px 4px; }
  .pill.latest svg { width: 24px; height: 24px; }
  .latest-info { text-align: center; margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile-name { font-weight: 800; font-size: 16px; }
  .tile-when { display: inline; margin: 0; }
  .foot-wrap { container-type: inline-size; border-top: 1px solid #2b313a; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 18px 16px; font-size: 13px; color: #c9ced6; }
  .foot-label { min-width: 0; }
  .foot-actions { display: flex; align-items: center; gap: 10px; flex: none; }
  .reconnect { width: 132px; height: 36px; border-radius: 18px; padding: 0 10px; background: #2b313a; color: #e9e6df;
    font-weight: 800; font-size: 12px; letter-spacing: .5px; display: flex; align-items: center; justify-content: center;
    gap: 6px; white-space: nowrap; box-shadow: 0 2px 0 #0b0d10; }
  .reconnect[hidden] { display: none; }
  .reconnect svg { width: 18px; height: 18px; flex: none; }
  .reconnect.busy svg { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .reconnect:active:not(:disabled) { transform: translateY(1px); }
  .forget { width: 36px; height: 36px; border-radius: 18px; padding: 0; background: transparent; color: #a9b0ba;
    display: flex; align-items: center; justify-content: center; }
  .forget svg { width: 20px; height: 20px; }
  @container (max-width: 400px) { .foot-actions .reconnect { width: 36px; padding: 0; } .foot-actions .reconnect span { display: none; } }
  .switch { width: 64px; height: 36px; border-radius: 18px; background: #3a3f47; position: relative; flex: none; }
  .switch::after { content: ''; position: absolute; top: 4px; left: 4px; width: 28px; height: 28px; border-radius: 50%;
    background: #d9dde3; transition: left .15s; }
  .switch.on { background: #2f9a4f; } .switch.on::after { left: 32px; }
  .vol-step { width: 40px; height: 40px; border-radius: 12px; background: #2b313a; color: #e9e6df;
    font-size: 22px; font-weight: 800; line-height: 1; padding: 0; box-shadow: 0 3px 0 #0b0d10; }
  .vol-step:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 #0b0d10; }
  input.volume { width: 100%; height: 32px; margin: 0; accent-color: #ffd84a; }
  .vol-value { font: 700 16px/1 ui-monospace, Menlo, Consolas, monospace; text-align: right; }
  .volume-line { display: grid; grid-template-columns: 22px 32px minmax(0, 1fr) 32px 46px; align-items: center; gap: 8px;
    margin: 0 18px 12px; padding: 4px 10px; height: 40px; box-sizing: border-box; border-radius: 12px; background: #14181d;
    box-shadow: inset 0 2px 6px rgba(0,0,0,.5); }
  .volume-line .vol-icon { width: 22px; height: 22px; color: #a9b0ba; }
  .volume-line .vol-step { width: 32px; height: 28px; border-radius: 9px; font-size: 18px; box-shadow: 0 2px 0 #0b0d10; }
  .volume-line input.volume { height: 28px; }
  .volume-line .vol-value { font-size: 14px; }
  .star-title { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .star-name { color: #e9e6df; letter-spacing: 0; font-weight: 700; font-size: 12px; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .star-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; justify-items: center; }
  .star-btn { width: 100%; max-width: 52px; aspect-ratio: 1; padding: 0; border-radius: 14px; background: #2b313a; color: #c9ced6;
    display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 0 #0b0d10; }
  .star-btn svg { width: 60%; height: 60%; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .star-btn[aria-pressed="true"] { background: #8467f2; color: #fff; box-shadow: 0 3px 0 #4a36a8, 0 0 12px rgba(132,103,242,.5); }
  .star-btn:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 #0b0d10; }
  .asleep { display: flex; align-items: center; justify-content: space-between; gap: 10px;
    margin: 0 18px 14px; padding: 10px 12px; border-radius: 10px; background: #2a2f37; color: #ffd84a;
    font-size: 13px; line-height: 1.35; height: 74px; box-sizing: border-box; overflow: hidden; }
  .asleep .reconnect { flex: none; }
  .card { container-type: inline-size; }
  @container (max-width: 440px) { .asleep .reconnect:not(.pair) { width: 36px; padding: 0; } .asleep .reconnect:not(.pair) span { display: none; } .asleep .reconnect.pair { width: 88px; } }
  .asleep .reconnect.away { visibility: hidden; }
  .asleep.ok { color: #9fe6b0; }
  .asleep a { color: inherit; }
  dialog { border: 0; border-radius: 16px; padding: 18px; background: #1b2027; color: #e9e6df; width: min(340px, 88vw);
    box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  dialog::backdrop { background: rgba(0,0,0,.55); }
  dialog label { display: block; font-size: 11px; font-weight: 700; letter-spacing: 1px; color: #a9b0ba; margin: 0 0 6px; }
  dialog input { width: 100%; box-sizing: border-box; height: 42px; border-radius: 10px; border: 1px solid #3a3f47;
    background: #14181d; color: #e9e6df; padding: 0 12px; font: inherit; font-size: 16px; margin-bottom: 16px; }
  .swatches { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 18px; }
  .swatch { height: 52px; border-radius: 12px; border: 3px solid transparent; padding: 0;
    background: linear-gradient(var(--roof-a), var(--roof-b)); color: var(--plate-ink); font-size: 12px; font-weight: 700; }
  .swatch[aria-pressed="true"] { border-color: #fff; }
  .dialog-buttons { display: flex; justify-content: flex-end; gap: 10px; }
  .dialog-buttons button { height: 40px; padding: 0 18px; border-radius: 20px; font-weight: 800; background: #2b313a; color: #e9e6df; }
  .dialog-buttons .save { background: #ffd84a; color: #3a2a00; }
`;

const svg = (d) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON_HORN = svg('M3 10v4h4l5 4V6L7 10H3zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z');
const ICON_RECONNECT = svg('M12 4V1L8 5l4 4V6a6 6 0 0 1 5.7 7.9l1.5 1.5A8 8 0 0 0 12 4zm0 14a6 6 0 0 1-5.7-7.9L4.8 8.6A8 8 0 0 0 12 20v3l4-4-4-4z');
const ICON_STOP = svg('M8 5h8l3 3v8l-3 3H8l-3-3V8z');
const ICON_TRASH = svg('M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z');

function dial() {
  // 240° gauge from -100 (left) to +100 (right).
  const ticks = [];
  for (let v = -100; v <= 100; v += 20) {
    const a = (v / 100) * 120 * Math.PI / 180;
    const x1 = 100 + Math.sin(a) * 78, y1 = 100 - Math.cos(a) * 78;
    const x2 = 100 + Math.sin(a) * (v % 50 === 0 ? 64 : 70), y2 = 100 - Math.cos(a) * (v % 50 === 0 ? 64 : 70);
    ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#c9ced6" stroke-width="${v % 50 === 0 ? 3 : 1.5}"/>`);
  }
  const arc = (from, to, colour) => {
    const pt = (v) => { const a = (v / 100) * 120 * Math.PI / 180; return `${(100 + Math.sin(a) * 84).toFixed(1)} ${(100 - Math.cos(a) * 84).toFixed(1)}`; };
    return `<path d="M${pt(from)} A84 84 0 ${Math.abs(to - from) > 150 ? 1 : 0} 1 ${pt(to)}" stroke="${colour}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  };
  return `<svg viewBox="0 0 200 164" role="img" aria-label="Speedometer">
    ${arc(-100, -2, '#ff8a5c')}${arc(2, 100, '#3ddc63')}${ticks.join('')}
    <text x="27" y="160" fill="#ff8a5c" font-size="12" font-weight="700" text-anchor="middle">REV</text>
    <text x="173" y="160" fill="#3ddc63" font-size="12" font-weight="700" text-anchor="middle">FWD</text>
    <g class="needle"><line x1="100" y1="100" x2="100" y2="30" stroke="#ff3030" stroke-width="4" stroke-linecap="round"/></g>
    <circle cx="100" cy="100" r="9" fill="#d9b56a"/>
    <text class="value" x="100" y="130" fill="#e9e6df" font-size="20" font-weight="700" text-anchor="middle">0%</text>
    <text x="100" y="145" fill="#a9b0ba" font-size="9" font-weight="700" letter-spacing="1.5" text-anchor="middle">POWER</text>
  </svg>`;
}

// Ends a message with a full stop unless it already ends a sentence.
const sentence = (text) => (/[.?!]$/.test(text) ? text : `${text}.`);

function ago(ms) {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export class DuploCab extends HTMLElement {
  set train(train) {
    if (this._train === train) return;
    this._train?.removeEventListener('change', this._onChange);
    this._train = train;
    this._onChange ??= () => this._update();
    train.addEventListener('change', this._onChange);
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._build();
    this._update();
  }

  get train() { return this._train; }

  connectedCallback() {
    // "12s ago" under the latest tile keeps counting.
    this._tick = setInterval(() => this._el && this._renderTiles(), 10000);
  }

  disconnectedCallback() { clearInterval(this._tick); }

  _build() {
    this._shownSpeed = undefined;
    const colours = Object.entries(LIGHTS).map(([name, c]) =>
      `<button class="colour ${name === 'off' ? 'off' : ''}" style="--c:${c}" data-colour="${name}"
        aria-label="Headlight ${name.replace('_', ' ')}" title="${name.replace('_', ' ')}"></button>`).join('');
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <div class="card" data-tint="none">
        <div class="roof"></div>
        <div class="head">
          <button class="plate" title="Name and colour"></button>
          <div class="lamps">
            <div class="lamp"><span class="led conn"></span>Link</div>
            <div class="lamp"><span class="led batt"></span>Battery</div>
          </div>
        </div>
        <div class="volume-line">
          <span class="vol-icon">${ICON_HORN}</span>
          <button class="vol-step vol-down" aria-label="Quieter">−</button>
          <input class="volume" type="range" min="0" max="100" step="5" value="50" aria-label="Volume">
          <button class="vol-step vol-up" aria-label="Louder">+</button>
          <span class="vol-value">–</span>
        </div>
        <div class="asleep" role="status"><span class="asleep-text"></span>
          <button class="reconnect banner-reconnect" aria-label="Connect to the train">${ICON_RECONNECT}<span>CONNECT</span></button></div>
        <div class="console">
          <div class="left">
            <div class="dial">${dial()}<div class="readout"></div></div>
            <button class="big horn">${ICON_HORN}HORN</button>
            <button class="big stop">${ICON_STOP}STOP</button>
          </div>
          <div class="throttle">
            <button class="step up" aria-label="Faster forward">▲<small>+5</small></button>
            <div class="slot"><input class="lever" type="range" min="-100" max="100" step="1" value="0"
              aria-label="Throttle"></div>
            <button class="step down" aria-label="Slower or reverse">▼<small>−5</small></button>
          </div>
        </div>
        <div class="section"><div class="title">HEADLIGHTS</div><div class="colours-wrap"><div class="colours">${colours}</div></div></div>
        <div class="section star-section"><div class="title star-title"><span>PURPLE TILE</span><span class="star-name"></span></div>
          <div class="star-row">${STAR_SOUNDS.map(([key, label, icon]) =>
            `<button class="star-btn" data-star="${key}" aria-pressed="false" aria-label="Purple tile: ${label}" title="${label}"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg></button>`).join('')}</div></div>
        <div class="info">
          <div class="panel tiles-panel">
            <div class="title">TILES</div>
            <div class="tiles">
              <div class="history">${'<div class="pill empty"></div>'.repeat(4)}</div>
              <div class="pill latest"></div>
            </div>
            <div class="latest-info"><span class="tile-name">–</span> <span class="sub tile-when"></span></div>
          </div>
          <div class="panel">
            <div class="title">BATTERY</div>
            <div class="battery"><div class="big-number pct">–</div><div class="cell"><div class="charge"></div></div></div>
            <div class="sub volts"></div>
          </div>
        </div>
        <div class="foot-wrap"><div class="foot"><span class="foot-label">Stay connected</span>
          <div class="foot-actions">
            <button class="reconnect foot-reconnect" aria-label="Reconnect to the train" title="Drop the connection and connect again">${ICON_RECONNECT}<span>RECONNECT</span></button>
            <button class="switch" role="switch" aria-label="Stay connected"
              title="Off lets the train go, so the LEGO app or Home Assistant can connect"></button>
            <button class="forget" aria-label="Remove this train" title="Remove this train from this browser">${ICON_TRASH}</button>
          </div></div></div>
      </div>
      <dialog class="train-dialog">
        <form method="dialog">
          <label for="train-name">NAME</label>
          <input id="train-name" class="name-input" maxlength="40" autocomplete="off">
          <label>COLOUR</label>
          <div class="swatches">${TRAIN_COLOURS.map((c) =>
            `<button type="button" class="swatch" data-tint="${c}" data-swatch="${c}" aria-pressed="false">${c === 'none' ? 'None' : c[0].toUpperCase() + c.slice(1)}</button>`).join('')}</div>
          <div class="dialog-buttons"><button value="cancel" formnovalidate>Cancel</button><button value="save" class="save">Save</button></div>
        </form>
      </dialog>`;
    const $ = (s) => this.shadowRoot.querySelector(s);
    const $$ = (s) => [...this.shadowRoot.querySelectorAll(s)];
    this._el = {
      card: $('.card'), dialog: $('.train-dialog'), nameInput: $('.name-input'), swatches: $$('.swatch'),
      plate: $('.plate'), conn: $('.led.conn'), batt: $('.led.batt'), asleep: $('.asleep'), asleepText: $('.asleep-text'),
      needle: $('.needle'), value: $('.dial .value'), readout: $('.readout'), lever: $('.lever'),
      stop: $('.stop'), horn: $('.horn'), colours: $$('.colour'),
      charge: $('.charge'), pct: $('.pct'), volts: $('.volts'), pill: $('.pill.latest'),
      history: $$('.history .pill'), up: $('.step.up'), down: $('.step.down'),
      tileName: $('.tile-name'), tileWhen: $('.tile-when'), sw: $('.switch'), forget: $('.forget'),
      bannerReconnect: $('.banner-reconnect'), footReconnect: $('.foot-reconnect'),
      volume: $('.volume'), volValue: $('.vol-value'), volDown: $('.vol-down'), volUp: $('.vol-up'),
      starName: $('.star-name'), chips: $$('.star-btn'),
    };
    const el = this._el;
    const t = () => this._train;
    const run = (promise) => promise?.catch?.((err) => this._fail(err));

    // Sends the speed while the lever moves: at once, then at most every SEND_MS,
    // always ending with the latest value.
    this._pending = null;
    this._timer = null;
    const send = (v) => {
      this._holdUntil = Date.now() + HOLD_MS;
      this._pending = v;
      if (this._timer) return;
      const fire = () => {
        if (this._pending === null) { this._timer = null; return; }
        const value = this._pending;
        this._pending = null;
        run(t().setSpeed(value));
        this._timer = setTimeout(fire, SEND_MS);
      };
      fire();
    };
    const lever = el.lever;
    // The speed the train was last given, or reported when the lever isn't in use.
    this._sent = null;
    const setSpeed = (speed) => {
      speed = Math.max(-100, Math.min(100, Math.round(speed / STEP) * STEP));
      this._showSpeed(speed);
      if (speed !== this._sent) { this._sent = speed; send(speed); }
      else this._holdUntil = Date.now() + HOLD_MS;
      return speed;
    };
    // While dragging the lever stays under the finger; let go, it sits on the speed it set.
    lever.addEventListener('pointerdown', () => { this._dragging = true; });
    for (const end of ['pointerup', 'pointercancel']) lever.addEventListener(end, () => { this._dragging = false; });
    lever.addEventListener('input', () => setSpeed(toSpeed(Number(lever.value))));
    lever.addEventListener('change', () => {
      this._dragging = false;
      lever.value = String(toLever(setSpeed(toSpeed(Number(lever.value)))));
    });
    const current = () => this._sent ?? toSpeed(Number(lever.value));
    const step = (delta) => { lever.value = String(toLever(setSpeed(current() + delta))); };
    el.up.addEventListener('click', () => step(STEP));
    el.down.addEventListener('click', () => step(-STEP));
    el.stop.addEventListener('click', () => {
      this._pending = null;
      this._holdUntil = Date.now() + HOLD_MS;
      this._sent = 0;
      lever.value = '0';
      this._showSpeed(0);
      run(t().stop());
    });
    el.horn.addEventListener('click', () => run(t().horn()));
    for (const b of el.colours) b.addEventListener('click', () => run(t().setLight(b.dataset.colour)));
    for (const b of el.chips) b.addEventListener('click', () => run(t().setStarTile(b.dataset.star)));

    // The name plate opens the train's name and colour.
    let picked = 'none';
    const pick = (c) => {
      picked = c;
      for (const b of el.swatches) b.setAttribute('aria-pressed', String(b.dataset.swatch === c));
    };
    for (const b of el.swatches) b.addEventListener('click', () => pick(b.dataset.swatch));
    el.plate.addEventListener('click', () => {
      el.nameInput.value = t().name;
      pick(t().colour);
      el.dialog.showModal();
    });
    el.dialog.addEventListener('close', () => {
      if (el.dialog.returnValue !== 'save') return;
      t().rename(el.nameInput.value);
      t().setColour(picked);
    });
    el.sw.addEventListener('click', () => run(t().setKeepConnected(!t().keepConnected)));
    el.forget.addEventListener('click', () => {
      if (window.confirm(`Remove ${t().name} from this browser? You can add it again with Add a train.`)) {
        this.dispatchEvent(new CustomEvent('forget', { bubbles: true, detail: { train: t() } }));
      }
    });
    const reconnect = () => {
      this._error = null;
      run(t().reconnect());
    };
    el.bannerReconnect.addEventListener('click', reconnect);
    el.footReconnect.addEventListener('click', reconnect);

    // Volume: sent when the slider is let go or a step button is pressed.
    const vol = el.volume;
    const setVolume = (v) => {
      v = Math.max(0, Math.min(100, Math.round(v / STEP) * STEP));
      vol.value = String(v);
      el.volValue.textContent = `${v}%`;
      this._volHoldUntil = Date.now() + HOLD_MS;
      run(t().setVolume(v));
    };
    vol.addEventListener('pointerdown', () => { this._volDragging = true; });
    for (const end of ['pointerup', 'pointercancel']) vol.addEventListener(end, () => { this._volDragging = false; });
    vol.addEventListener('input', () => { el.volValue.textContent = `${vol.value}%`; });
    vol.addEventListener('change', () => { this._volDragging = false; setVolume(Number(vol.value)); });
    el.volDown.addEventListener('click', () => setVolume(Number(vol.value) - STEP));
    el.volUp.addEventListener('click', () => setVolume(Number(vol.value) + STEP));
  }

  _fail(err) {
    this._error = err?.message || String(err);
    this._update();
  }

  _showSpeed(v) {
    if (v === this._shownSpeed) return;
    this._shownSpeed = v;
    const angle = Math.max(-100, Math.min(100, v)) / 100 * 120;
    this._el.needle.setAttribute('transform', `rotate(${angle} 100 100)`);
    this._el.value.textContent = `${v > 0 ? '+' : ''}${Math.round(v)}%`;
  }

  _renderTiles() {
    const el = this._el;
    const recent = this._train.tiles.slice(-5);
    const latest = recent.pop();
    const icon = (type) => {
      const [, , ink, path] = TILES[type] || TILES.unknown;
      return `<svg viewBox="0 0 24 24" stroke="${ink}"><path d="${path}"/></svg>`;
    };
    const older = Array(4 - recent.length).fill(null).concat(recent);
    older.forEach((item, i) => {
      const pill = el.history[i];
      const info = item ? TILES[item[1]] || TILES.unknown : null;
      pill.className = `pill${item ? '' : ' empty'}`;
      pill.style.background = info ? info[1] : '';
      pill.innerHTML = item ? icon(item[1]) : '';
      pill.title = item ? `${info[0]} · ${ago(item[0])}` : '';
    });
    if (!latest) {
      el.tileName.textContent = 'None yet';
      el.pill.style.background = '#2b313a';
      el.pill.innerHTML = '';
      el.tileWhen.textContent = '';
      return;
    }
    const info = TILES[latest[1]] || TILES.unknown;
    el.tileName.textContent = info[0];
    el.pill.style.background = info[1];
    el.pill.innerHTML = icon(latest[1]);
    el.tileWhen.textContent = ago(latest[0]);
  }

  _update() {
    const t = this._train, el = this._el;
    if (!t || !el) return;
    const connected = t.connected;
    const connecting = t.state === 'connecting';
    el.plate.textContent = t.name;
    el.card.dataset.tint = t.colour in TINTS ? t.colour : 'none';
    el.conn.className = `led conn ${connected ? (t.noAnswer ? 'on amber' : 'on green') : connecting ? 'on amber blink' : 'on red'}`;
    const low = !!t.batteryLow;
    const level = t.battery;
    // Green above 40 %, orange to 21 %, red (blinking) at 20 % or a low-voltage alert.
    el.batt.className = `led batt ${low ? 'on red blink'
      : level !== null && level <= 40 ? 'on amber' : level !== null ? 'on green' : ''}`;

    // The banner: why the controls are greyed out, and what to do about it.
    let banner = '';
    if (connecting) banner = 'Connecting to the train…';
    else if (connected && t.noAnswer) {
      banner = "Connected, but the train isn't answering. Pair it once in this device's Bluetooth settings, then press Reconnect.";
    } else if (connected && this._error) banner = this._error;
    else if (t.needsPick) {
      banner = 'Wake the train, press Connect and choose DUPLO Train. The browser asks again after the page is reloaded.';
    } else if (!connected && t.pairingFailed) {
      // Chrome pairs by itself while connecting; it needs the train awake and, on some
      // devices, a yes to the system's pairing prompt. Pairing by hand is the fallback.
      // On Windows, Chrome's own pairing worked once and then kept failing (2026-12-13), while
      // pairing once in Windows always worked. Elsewhere, let the browser try first.
      banner = /Windows/.test(navigator.userAgent)
        ? 'Pair it once in Windows (Settings → Bluetooth → Add device), then press Pair.'
        : t.pairFailures > 1
          ? 'Still not paired. Pair it in Bluetooth settings (see Help), then press Pair.'
          : 'Not paired yet. Keep the train awake, press Pair and accept any pairing prompt.';
    } else if (!connected && !t.keepConnected) banner = 'Let go: the LEGO app or Home Assistant can use the train now.';
    else if (!connected) {
      const wake = 'Press the button on the bottom of the train to wake it.';
      banner = !t.error ? wake : /dropped|Pairing/.test(t.error) ? sentence(t.error) : `${sentence(t.error)} ${wake}`;
    }
    // The line always keeps its place, so the controls below never move.
    const ok = connected && !t.noAnswer && !this._error;
    if (ok) banner = 'Connected. Drive away!';
    el.asleep.classList.toggle('ok', ok);
    el.asleepText.textContent = banner;
    el.bannerReconnect.classList.toggle('away', ok);
    el.bannerReconnect.querySelector('span').textContent = connected ? 'RECONNECT' : t.pairingFailed ? 'PAIR' : 'CONNECT';
    el.bannerReconnect.classList.toggle('pair', !connected && !!t.pairingFailed);
    if (connected) this._error = null;

    const speed = t.motor ?? t.speedSetpoint ?? 0;
    if (!this._dragging && !(Date.now() < (this._holdUntil || 0))) {
      el.lever.value = String(toLever(Math.round(speed / STEP) * STEP));
      this._sent = speed;
      this._showSpeed(speed);
    }
    const signed = (v) => (v === null ? '–' : `${v > 0 ? '+' : ''}${Math.round(v)}%`);
    el.readout.innerHTML = connected
      ? `<span title="How fast the wheels actually turn">SPEED ${signed(t.measuredSpeed)}</span>`
      : '<span>OFFLINE</span>';

    for (const b of [el.lever, el.up, el.down, el.stop, el.horn, ...el.colours, ...el.chips,
      el.volume, el.volDown, el.volUp]) b.disabled = !connected;
    for (const b of el.colours) b.classList.toggle('selected', b.dataset.colour === t.light);
    el.sw.classList.toggle('on', t.keepConnected);
    el.sw.setAttribute('aria-checked', String(t.keepConnected));
    el.footReconnect.disabled = connecting;
    for (const b of [el.bannerReconnect, el.footReconnect]) b.classList.toggle('busy', connecting);

    if (!this._volDragging && !(Date.now() < (this._volHoldUntil || 0))) {
      if (t.volume !== null) el.volume.value = String(t.volume);
      el.volValue.textContent = t.volume === null ? '–' : `${t.volume}%`;
    }
    el.starName.textContent = (STAR_SOUNDS.find(([key]) => key === t.starTile) || [])[1] || '';
    for (const b of el.chips) b.setAttribute('aria-pressed', String(b.dataset.star === t.starTile));

    el.pct.textContent = level === null ? '–' : `${level}%`;
    el.charge.style.width = `${level ?? 0}%`;
    el.charge.style.background = level !== null && (level <= 20 || low) ? '#ff3b30' : level !== null && level <= 40 ? '#ffb020' : '#3ddc63';
    el.volts.textContent = t.voltage === null ? (low ? 'Low battery' : connected ? '' : 'Last reading')
      : `${(t.voltage / 1000).toFixed(2)} V${low ? ' · low' : ''}`;
    this._renderTiles();
  }
}

if (!customElements.get('duplo-cab')) customElements.define('duplo-cab', DuploCab);
