// Computer-keyboard (PC keys) fretboard + Web MIDI guitar/controller input, shared by the player, editor and composer.
// Layout (by physical key, so any keyboard language works): 4 rows = 4 consecutive frets, 6 columns = 6 strings.
//   columns left -> right = strings 6 5 4 3 2 1 (thickest to thinnest, like the lanes on screen)
//   Z X C V B N  = fret p        (p = the hand position, 0 = open strings)
//   A S D F G H  = fret p + 1
//   Q W E R T Y  = fret p + 2
//   1 2 3 4 5 6  = fret p + 3
// [ and ] move the hand position p down / up one fret (0..20); the current position is announced on screen.
import { TUNINGS, midiAt } from '../shared/fretboard.js';

const ROWS = [
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY'],
  ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'],
];
/** physical key code -> { row (fret offset 0..3), s (string 6..1) } */
const KEYMAP = new Map(ROWS.flatMap((row, r) => row.map((c, i) => [c, { row: r, s: 6 - i }])));
export const MAX_POSITION = 20;

export const describe = (p) => `Hand position fret ${p}: Z row = ${p} · A row = ${p + 1} · Q row = ${p + 2} · 1 row = ${p + 3}  (columns = strings 6 to 1)`;

let toastEl, toastT;
export function toast(text) {
  toastEl ||= Object.assign(document.createElement('div'), { className: 'kbtoast', role: 'status' }); if (!toastEl.isConnected) document.body.append(toastEl);
  toastEl.textContent = text; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 1900);
}

const tuningOf = (t) => { const v = typeof t === 'function' ? t() : t; return Array.isArray(v) ? v : TUNINGS.standard.midi; };

/**
 * @returns unbind() (with .position() = current hand position).
 * cb: {onDown(midi, {midi,s,f}), onUp(midi, {midi,s,f}), onPosition?(p)}.  tuning: MIDI array (low -> high) or () => array.
 */
export function bindComputerKeyboard(cb, { base = 0, tuning = TUNINGS.standard.midi } = {}) {
  let pos = Math.max(0, Math.min(MAX_POSITION, base)); const down = new Map(); // physical key -> info it started (survives position changes)
  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  const kd = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (e.code === 'BracketRight' || e.code === 'BracketLeft') {
      pos = Math.max(0, Math.min(MAX_POSITION, pos + (e.code === 'BracketRight' ? 1 : -1))); cb.onPosition?.(pos); toast(describe(pos)); e.preventDefault(); return;
    }
    const k = KEYMAP.get(e.code);
    if (!k || e.repeat || down.has(e.code)) return;
    const f = pos + k.row; const info = { s: k.s, f, midi: midiAt(k.s, f, tuningOf(tuning)) };
    down.set(e.code, info); e.preventDefault(); cb.onDown(info.midi, info);
  };
  const ku = (e) => { const info = down.get(e.code); if (!info) return; down.delete(e.code); cb.onUp(info.midi, info); };
  const blur = () => { for (const info of down.values()) cb.onUp(info.midi, info); down.clear(); };
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  return Object.assign(() => { blur(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); }, { position: () => pos });
}

/** Panel widget: live hand-position readout + MIDI status. Place keyboardPanelHtml() in a view, then bindKeyboardPanel(root, callbacks). */
export const keyboardPanelHtml = () => `<div class="kbpanel"><b>PC keys</b>
  <small class="muted kb-pos"></small><small class="muted">[ ] = hand position down / up one fret</small><small class="muted kb-midi"></small></div>`;

export function bindKeyboardPanel(root, cb, { base = 0, tuning = TUNINGS.standard.midi } = {}) {
  const el = root.querySelector('.kb-pos'); let unbind;
  const paint = () => { el.textContent = describe(unbind?.position?.() ?? base); };
  unbind = bindComputerKeyboard({ ...cb, onPosition: (p) => { cb.onPosition?.(p); paint(); } }, { base, tuning }); paint();
  return unbind;
}

/** Web MIDI input (USB / Bluetooth MIDI guitars and controllers; Chrome, Edge, Android). Hot-plug aware. @returns unbind(). */
export function bindMidi(cb, onStatus = () => {}) {
  let access = null, dead = false;
  const hook = () => { const names = []; access?.inputs.forEach((i) => { names.push(i.name); i.onmidimessage = (e) => { const [s, d1, d2] = e.data; const k = s & 0xf0; if (k === 0x90 && d2 > 0) cb.onDown(d1, d2 / 127); else if (k === 0x80 || (k === 0x90 && d2 === 0)) cb.onUp(d1); }; }); onStatus(names); };
  if (navigator.requestMIDIAccess) navigator.requestMIDIAccess().then((a) => { if (dead) return; access = a; a.onstatechange = hook; hook(); }).catch(() => onStatus([]));
  else onStatus(null);
  return () => { dead = true; access?.inputs.forEach((i) => { i.onmidimessage = null; }); if (access) access.onstatechange = null; };
}
