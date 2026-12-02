// TAB-roll canvas: six horizontal string lanes (thin high e on top, thick low E at the bottom, like a tab), time runs left to right.
// Click a lane to add a note at the current fret, type digits to retype the selected note's fret, drag to move (sideways = time, up/down = string),
// drag the right edge to resize, right-click / Delete to remove.
// View: size scale (60-200%), horizontal zoom, pan (hand tool / middle mouse / Space), pinch zoom on touch.
// Step input: a cursor that PC-key / MIDI note presses write into (see ui/editor.js).
import { STRINGS, MAX_FRET, midiAt, tuningMidi, noteName, stringNames, hasPosition, assignPositions } from '../shared/fretboard.js';
export const BASE_GUTTER = 46, BASE_ROW = 30;
const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E']; // fallback only; real names come from the tuning

export class Roll {
  /** @param lesson live lesson/project object (mutated). cb: {onChange, onSelect, onAudition(midi, s, f), onCursor?, onZoom?} */
  constructor(host, lesson, cb) {
    this.lesson = lesson; this.cb = cb;
    this.opts = { snap: 0.25, ppb: 64, part: 'lead', fret: 0, names: false, beats: 32, pan: false };
    this.scale = 1;
    this.sel = null; this.drag = null; this.playhead = null; this.cursor = null; this.pointers = new Map(); this.space = false; this.lanesDown = new Map(); this.digits = '';
    host.innerHTML = '<div class="rollscroll"><canvas class="rollgutter"></canvas><canvas class="rollmain"></canvas></div>';
    this.scroll = host.firstChild; this.gut = this.scroll.children[0]; this.cv = this.scroll.children[1];
    const c = this.cv; c.oncontextmenu = (e) => e.preventDefault();
    c.addEventListener('pointerdown', (e) => this.down(e)); c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    addEventListener('pointerup', this.up = (e) => this.release(e)); addEventListener('pointercancel', this.up);
    this.keyH = (e) => {
      const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel && !typing && !this.stepMode) { this.remove(this.sel); e.preventDefault(); }
      if (e.code === 'Space' && !typing && !this.stepMode) { this.space = true; this.cv.style.cursor = 'grab'; e.preventDefault(); }
      if (/^[0-9]$/.test(e.key) && this.sel && !typing && !this.stepMode && !e.ctrlKey && !e.metaKey && !e.altKey) { this.typeFret(e.key); e.preventDefault(); }
    };
    this.keyU = (e) => { if (e.code === 'Space') { this.space = false; this.cv.style.cursor = 'crosshair'; } };
    addEventListener('keydown', this.keyH); addEventListener('keyup', this.keyU);
    this.fitToNotes(true);
  }

  destroy() { removeEventListener('keydown', this.keyH); removeEventListener('keyup', this.keyU); removeEventListener('pointerup', this.up); removeEventListener('pointercancel', this.up); }

  get row() { return BASE_ROW * this.scale; }
  get gutterW() { return Math.round(BASE_GUTTER * Math.max(1, this.scale) * (this.scale > 1 ? 1.15 : 1)); }
  get ppb() { return this.opts.ppb * this.scale; }
  get tuning() { return tuningMidi(this.lesson.tuning); }
  /** Which track receives new notes: by id (compose) or by part (lesson editor). */
  track(key) { return this.lesson.tracks.find((t) => (t.id ?? t.part) === key) || this.lesson.tracks[0]; }
  all() { return this.lesson.tracks.flatMap((t) => (t.hidden ? [] : t.notes.map((n) => ({ n, part: t.part, track: t })))); }
  /** Make sure every note has a real string/fret for this tuning (imported or recorded notes only carry a pitch). */
  ensurePositions() {
    const miss = this.all().map(({ n }) => n).filter((n) => !hasPosition(n, this.tuning));
    if (miss.length) assignPositions(this.all().map(({ n }) => n), this.tuning);
  }
  laneY(s) { return (s - 1) * this.row; }

  /** Light up a lane (PC keys / MIDI / touch). Pass the string when known, else the lowest-fret position of the pitch is used. */
  keyOn(m, s) { this.lanesDown.set(m, s ?? this.guessString(m)); this.draw(); }
  keyOff(m) { this.lanesDown.delete(m); this.draw(); }
  guessString(m) { for (let i = 0; i < STRINGS; i++) { const f = m - this.tuning[i]; if (f >= 0 && f <= MAX_FRET) return STRINGS - i; } return 1; }
  setScale(s) { this.scale = s; this.resize(); }
  /** Scroll to the first note (or the start when empty); the 6 lanes always fit vertically. */
  fitToNotes(initial = false) {
    this.resize();
    const ts = this.all().map(({ n }) => n.t);
    if (!initial) this.scroll.scrollLeft = ts.length ? Math.max(0, Math.min(...ts) * this.ppb - 20) : 0;
  }

  resize() {
    this.ensurePositions();
    const end = Math.max(this.opts.beats, Math.ceil(Math.max(0, ...this.all().map(({ n }) => n.t + n.d)) / 4) * 4 + 8);
    this.cv.width = Math.ceil(end * this.ppb); this.cv.height = Math.ceil(STRINGS * this.row);
    this.gut.width = this.gutterW; this.gut.height = this.cv.height;
    this.draw();
  }

  pos(e) {
    const r = this.cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * (this.cv.width / r.width), y = (e.clientY - r.top) * (this.cv.height / r.height);
    return { x, y, beat: x / this.ppb, s: Math.min(STRINGS, Math.max(1, Math.floor(y / this.row) + 1)) };
  }
  snap(b) { const s = this.opts.snap; return Math.max(0, Math.round(b / s) * s); }
  hit(p) {
    for (const o of [...this.all()].reverse()) {
      const { n } = o; const x0 = n.t * this.ppb, x1 = (n.t + n.d) * this.ppb;
      if (n.s === p.s && p.x >= x0 && p.x <= x1) return { ...o, edge: p.x > x1 - 8 };
    }
    return null;
  }
  /** Put a note on string s at fret f (updates pitch). */
  place(n, s, f) { n.s = s; n.f = f; n.midi = midiAt(s, f, this.tuning); }

  /** Type a fret number for the selected note: two quick digits make fret 10-24. */
  typeFret(d) {
    const n = this.sel; if (!n) return;
    clearTimeout(this.digitTimer); let buf = this.digits + d; if (+buf > MAX_FRET) buf = d;
    this.digits = buf; this.digitTimer = setTimeout(() => { this.digits = ''; }, 900);
    this.place(n, n.s, +buf); this.opts.fret = +buf; this.cb.onAudition(n.midi, n.s, n.f); this.cb.onChange(); this.cb.onFret?.(+buf); this.draw();
  }

  // ---- pan / pinch / wheel ----
  panning(e) { return this.opts.pan || this.space || e.button === 1; }
  wheel(e) {
    if (e.ctrlKey || e.metaKey) { // ctrl+wheel = horizontal zoom, anchored at the pointer
      e.preventDefault(); const before = this.pos(e).beat; const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.opts.ppb = Math.min(260, Math.max(16, this.opts.ppb * f)); this.cb.onZoom?.(this.opts.ppb); this.resize();
      const r = this.cv.getBoundingClientRect(); this.scroll.scrollLeft = before * this.ppb - (e.clientX - r.left);
    } else if (e.shiftKey) { e.preventDefault(); this.scroll.scrollLeft += e.deltaY; }
  }

  down(e) {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) { // pinch: horizontal zoom
      const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ppb: this.opts.ppb }; this.drag = null; return;
    }
    if (this.panning(e)) { this.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, l: this.scroll.scrollLeft, t: this.scroll.scrollTop }; this.cv.style.cursor = 'grabbing'; try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ } return; }
    const p = this.pos(e); const h = this.hit(p);
    if (e.button === 2) { if (h) this.remove(h.n); return; }
    if (this.stepMode) { this.cursor = this.snap(p.beat); this.cb.onCursor?.(this.cursor); this.draw(); return; }
    if (h) {
      this.select(h.n); this.cb.onAudition(h.n.midi, h.n.s, h.n.f);
      this.drag = { n: h.n, mode: h.edge ? 'resize' : 'move', dx: p.beat - h.n.t, part: h.part };
    } else {
      const n = { t: this.snap(p.beat), d: Math.max(this.opts.snap, 0.25) };
      this.place(n, p.s, Math.max(0, Math.min(MAX_FRET, this.opts.fret | 0)));
      this.track(this.opts.part).notes.push(n); this.select(n); this.cb.onAudition(n.midi, n.s, n.f);
      this.drag = { n, mode: 'resize', dx: 0, part: this.opts.part }; this.cb.onChange(); this.resize();
    }
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  move(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.opts.ppb = Math.min(260, Math.max(16, this.pinch.ppb * (d / this.pinch.d))); this.cb.onZoom?.(this.opts.ppb); this.resize(); return;
    }
    if (this.drag?.mode === 'pan') { this.scroll.scrollLeft = this.drag.l - (e.clientX - this.drag.sx); this.scroll.scrollTop = this.drag.t - (e.clientY - this.drag.sy); return; }
    const p = this.pos(e);
    if (!this.drag) { this.cv.style.cursor = this.panning(e) ? 'grab' : this.stepMode ? 'text' : this.hit(p)?.edge ? 'ew-resize' : 'crosshair'; return; }
    const { n, mode, dx } = this.drag;
    if (mode === 'resize') n.d = Math.max(this.opts.snap, this.snap(p.beat) - n.t || this.opts.snap);
    else { n.t = this.snap(p.beat - dx); if (p.s !== n.s) { this.place(n, p.s, n.f); this.cb.onAudition(n.midi, n.s, n.f); } }
    this.draw();
  }

  release(e) {
    this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null;
    if (this.drag) { const was = this.drag.mode; this.drag = null; this.cv.style.cursor = this.opts.pan ? 'grab' : 'crosshair'; if (was !== 'pan') this.cb.onChange(); }
  }

  select(n) { this.sel = n; this.digits = ''; if (n && Number.isInteger(n.f)) { this.opts.fret = n.f; this.cb.onFret?.(n.f); } this.cb.onSelect(n); this.draw(); }
  remove(n) { for (const t of this.lesson.tracks) t.notes = t.notes.filter((x) => x !== n); if (this.sel === n) this.select(null); this.cb.onChange(); this.draw(); }

  draw() {
    const g = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, ppb = this.ppb, row = this.row;
    const css = getComputedStyle(document.documentElement); const col = (v, d) => css.getPropertyValue(v).trim() || d;
    g.clearRect(0, 0, W, H);
    for (let s = 1; s <= STRINGS; s++) { // lane stripes + the string itself (thicker toward the low E)
      const y = this.laneY(s);
      g.fillStyle = s % 2 ? 'rgba(120,140,180,.07)' : 'rgba(120,140,180,.02)'; g.fillRect(0, y, W, row);
      g.fillStyle = 'rgba(190,200,220,.55)'; g.fillRect(0, y + row / 2 - (0.5 + (s - 1) * 0.28), W, 1 + (s - 1) * 0.56);
    }
    const accent = col('--accent', '#22d3ee');
    for (const s of this.lanesDown.values()) { g.globalAlpha = 0.28; g.fillStyle = accent; g.fillRect(0, this.laneY(s), W, row); g.globalAlpha = 1; }
    const bpb = this.lesson.timeSig ? (this.lesson.timeSig[0] * 4) / this.lesson.timeSig[1] : 4;
    for (let b = 0; b * ppb < W; b += this.opts.snap) {
      const x = b * ppb; const bar = Math.abs(b % bpb) < 1e-6, beat = Math.abs(b % 1) < 1e-6;
      g.fillStyle = bar ? 'rgba(160,180,220,.45)' : beat ? 'rgba(160,180,220,.2)' : 'rgba(160,180,220,.07)'; g.fillRect(x, 0, 1, H);
      if (bar) { g.fillStyle = col('--muted', '#8fa0bd'); g.font = '10px system-ui'; g.fillText(String(Math.round(b / bpb) + 1), x + 3, 10); }
    }
    const fs = Math.max(9, Math.min(15, row * 0.55));
    for (const { n, part, track } of this.all()) {
      if (!Number.isInteger(n.s)) continue;
      const x = n.t * ppb, y = this.laneY(n.s), w = Math.max(14, n.d * ppb - 1);
      const c = track.color || (part === 'lead' ? col('--lead', '#38bdf8') : col('--rhythm', '#f59e0b'));
      g.fillStyle = c; g.globalAlpha = n === this.sel ? 1 : 0.88; g.beginPath(); g.roundRect(x, y + 3, w, Math.max(6, row - 6), 5); g.fill();
      g.strokeStyle = n === this.sel ? '#fff' : 'rgba(255,255,255,.35)'; g.lineWidth = n === this.sel ? 2 : 1; g.stroke();
      g.globalAlpha = 1; g.fillStyle = '#04101c'; g.font = `700 ${fs}px system-ui`; g.textBaseline = 'middle';
      const label = String(n.f) + (this.opts.names ? ' ' + noteName(n.midi) : '') + (n.lyric ? ' ' + n.lyric : '');
      if (w > 10 && row >= 14) g.fillText(label, x + 5, y + row / 2 + 0.5);
      g.textBaseline = 'alphabetic';
    }
    if (this.cursor != null) { g.fillStyle = '#34d399'; g.fillRect(this.cursor * ppb, 0, 2, H); g.fillRect(this.cursor * ppb - 4, 0, 10, 3); }
    if (this.playhead != null) { g.fillStyle = '#fbbf24'; g.fillRect(this.playhead * ppb, 0, 2, H); }
    // gutter (sticky left): the six open strings, thick low E at the bottom; lit while that string is played
    const GW = this.gutterW, gg = this.gut.getContext('2d'); gg.clearRect(0, 0, GW, H);
    gg.fillStyle = col('--bg', '#070b16'); gg.fillRect(0, 0, GW, H);
    const names = stringNames(this.tuning); const lit = new Set(this.lanesDown.values());
    const lfs = Math.max(10, Math.min(20, row * 0.5)); gg.textBaseline = 'middle';
    for (let s = 1; s <= STRINGS; s++) {
      const y = this.laneY(s), on = lit.has(s);
      gg.fillStyle = on ? accent : '#e2e8f0'; gg.fillRect(0, y + 1, GW, row - 2);
      gg.fillStyle = on ? '#04101c' : '#334155'; gg.font = `700 ${lfs}px system-ui`;
      gg.fillText(`${s}  ${names[STRINGS - s] || STRING_LABELS[s - 1]}`, 6, y + row / 2 + 0.5);
    }
    gg.textBaseline = 'alphabetic';
    gg.fillStyle = 'rgba(0,0,0,.35)'; gg.fillRect(GW - 1, 0, 1, H);
  }
}
