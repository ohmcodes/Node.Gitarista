/** Canvas renderer: six string lanes with falling notes, a fretboard strip (hit zone), hit VFX. Pure view of Player state.
 *  Geometry: lane i (0 = low E on the left .. 5 = high e on the right) is string 6-i. The strip below the hit line is the
 *  neck seen from the headstock: the nut is the hit line, frets run downward, so a falling note lands exactly on its string. */
import { MAX_FRET, STRINGS, TUNINGS, midiAt, noteName, positionsFor } from '../shared/fretboard.js';
const INLAY = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);
export const GRADE_COLORS = { perfect: '#22d3ee', good: '#4ade80', bad: '#fbbf24', missed: '#f87171' };
const WOUND = '#d6b36a', PLAIN = '#e5e7eb';

export class Stage {
  constructor(canvas, player) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.p = player;
    this.opts = { labels: 'fret', colorLead: '#38bdf8', colorRhythm: '#f59e0b', vfx: true, bg: true, bgStyle: 'aurora', hitFx: 'mix', fingers: false };
    this.pressed = new Map(); this.held = new Map(); this.fx = []; this.parts = []; this.pops = [];
    this.fLo = 1; this.maxFret = 12; this.nFrets = 8; // visible fret window on the strip: frets fLo .. fLo + nFrets - 1 (plus the open row)
    this.lo = 40; this.hi = 88;
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.onPress = () => {}; this.onRelease = () => {};
    // Multi-touch: every finger/pointer is tracked by id, so chords and held notes work. Sliding a finger glides across the strings/frets.
    this.fingers = new Map();
    canvas.style.touchAction = 'none'; canvas.style.userSelect = 'none'; canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.addEventListener('pointerdown', (e) => {
      const pos = this.posAtPointer(e); if (!pos) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic/inactive pointer */ } this.fingers.set(e.pointerId, pos); this.down(pos.midi, pos.s, pos.f);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.fingers.has(e.pointerId)) return;
      const pos = this.posAtPointer(e, true), old = this.fingers.get(e.pointerId);
      if (pos && (pos.s !== old.s || pos.f !== old.f)) { this.up(old.midi, old.s, old.f); this.fingers.set(e.pointerId, pos); this.down(pos.midi, pos.s, pos.f); }
    });
    const end = (e) => { const o = this.fingers.get(e.pointerId); if (!o) return; this.fingers.delete(e.pointerId); this.up(o.midi, o.s, o.f); };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('lostpointercapture', end);
  }

  get tuning() { return this.p.tuning || TUNINGS.standard.midi; }

  setSheet() {
    this.maxFret = 0;
    for (const e of this.p.events) if (e.f > this.maxFret) this.maxFret = e.f;
    this.maxFret = Math.max(this.maxFret, 5);
    const t = this.tuning; this.lo = Math.max(36, t[0]); this.hi = Math.min(92, t[STRINGS - 1] + MAX_FRET);
    this.fLo = 1; this.layout();
  }

  resize() {
    const r = this.c.parentElement.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    this.W = r.width; this.H = r.height;
    this.c.width = this.W * dpr; this.c.height = this.H * dpr;
    this.c.style.width = this.W + 'px'; this.c.style.height = this.H + 'px';
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout();
  }

  layout() {
    if (!this.W) return;
    this.LW = Math.min(this.W, 760); this.x0 = (this.W - this.LW) / 2; this.lw = this.LW / STRINGS;
    const target = Math.min(300, Math.max(130, this.H * 0.36));
    const rows = Math.max(5, Math.min(13, Math.floor(target / 24))); // rows = open row + fret rows
    this.rh = target / rows; this.kh = target; this.nFrets = rows - 1;
    this.hitY = this.H - this.kh;
    if (this.maxFret <= this.nFrets) this.fLo = 1; else this.fLo = Math.max(1, Math.min(this.fLo, MAX_FRET - this.nFrets + 1));
  }

  /** x of the centre of string s (1..6): low E (6) on the left. */
  laneX(s) { return this.x0 + (STRINGS - s + 0.5) * this.lw; }
  /** y of the centre of fret f's row on the strip (open row = fret 0); frets outside the window clamp to the edge. */
  rowY(f) { const r = f <= 0 ? 0 : Math.max(1, Math.min(this.nFrets, f - this.fLo + 1)); return this.hitY + (r + 0.5) * this.rh; }
  inWindow(f) { return f <= 0 || (f >= this.fLo && f < this.fLo + this.nFrets); }

  /** Keep the fretboard window on the frets that are about to be played (only matters when the lesson spans more frets than fit). */
  followFrets() {
    if (this.maxFret <= this.nFrets) return;
    const p = this.p; let lo = Infinity, hi = 0, seen = 0;
    for (const e of p.events) {
      if (e.t > p.pos + 1.5 && seen) break;
      if (e.t < p.pos - 0.2 || e.state === 'hit' || e.state === 'auto' || !(e.f > 0)) continue;
      seen++; lo = Math.min(lo, e.f); hi = Math.max(hi, e.f);
    }
    if (!seen) return;
    if (lo >= this.fLo && hi < this.fLo + this.nFrets) return;
    this.fLo = Math.max(1, Math.min(lo, MAX_FRET - this.nFrets + 1));
  }

  /** Animated backgrounds. Speed follows tempo; brightness pulses on every hit (this.hitPulse). */
  drawBackground(g, dt, css) {
    const st = this.bgState || (this.bgState = { t: 0, pulse: 0, stars: [], flies: [], notes: [], bars: [] });
    const light = document.documentElement.dataset.theme === 'light';
    const accent = css.getPropertyValue('--accent').trim() || '#22d3ee';
    const W = this.W, H = this.hitY, style = this.opts.bgStyle || 'aurora';
    const moving = this.p.running && !this.p.waiting;
    const speed = (moving ? this.p.bps : 0.3) * 0.012 + 0.004;
    st.t += dt; st.pulse = Math.max(0, st.pulse - dt * 1.6); if (this.hitPulse) { st.pulse = 1; this.hitPulse = 0; }
    const ink = light ? '#1e3a8a' : '#ffffff'; const P = st.pulse;
    const cols = [accent, this.opts.colorLead, this.opts.colorRhythm];
    const rnd = Math.random;
    const aurora = () => {
      [[accent, 0.25, 0.3, 0.9], [this.opts.colorLead, 0.7, 0.5, 1.3], [this.opts.colorRhythm, 0.5, 0.8, 1.7]].forEach(([col, bx, by, sp], i) => {
        const cx = W * (bx + 0.22 * Math.sin(st.t * 0.17 * sp + i * 2)), cy = H * (by + 0.2 * Math.cos(st.t * 0.13 * sp + i));
        const r = Math.max(W, H) * (0.45 + 0.06 * Math.sin(st.t * 0.5 + i));
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col + '55'); rg.addColorStop(1, col + '00');
        g.globalAlpha = ((light ? 0.16 : 0.2) + P * 0.18) * 2.2; g.fillStyle = rg; g.fillRect(0, 0, W, H);
      }); g.globalAlpha = 1;
    };
    const stars = () => {
      if (!st.stars.length) st.stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), z: 0.2 + rnd() * 0.8, tw: rnd() * 6 }));
      g.fillStyle = ink;
      for (const s of st.stars) {
        s.y += speed * s.z * dt * 60; if (s.y > 1) { s.y = 0; s.x = rnd(); }
        g.globalAlpha = (0.15 + 0.5 * Math.abs(Math.sin(st.t * 1.5 + s.tw))) * s.z * (0.6 + P);
        const sz = 0.8 + s.z * 1.8; g.fillRect(s.x * W, s.y * H, sz, sz * (1 + speed * 60));
      } g.globalAlpha = 1;
    };
    const warp = () => { // starfield flying outward from the centre
      if (st.warp?.length !== 90) st.warp = Array.from({ length: 90 }, () => ({ a: rnd() * 6.283, r: rnd(), s: 0.3 + rnd() }));
      const cx = W / 2, cy = H * 0.55, R = Math.hypot(W, H) / 2; g.lineCap = 'round';
      for (const s of st.warp) {
        const prev = s.r; s.r += dt * (0.12 + speed * 14) * s.s * (1 + P); if (s.r > 1) { s.r = 0; s.a = rnd() * 6.283; continue; }
        const x1 = cx + Math.cos(s.a) * prev * prev * R, y1 = cy + Math.sin(s.a) * prev * prev * R, x2 = cx + Math.cos(s.a) * s.r * s.r * R, y2 = cy + Math.sin(s.a) * s.r * s.r * R;
        g.strokeStyle = cols[((s.s * 7) | 0) % 3]; g.globalAlpha = Math.min(1, s.r * 1.4) * (light ? 0.5 : 0.8); g.lineWidth = 0.6 + s.r * 2.4; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      } g.globalAlpha = 1;
    };
    const synth = () => { // retro sun + perspective grid scrolling toward you
      const hy = H * 0.55; const sg = g.createLinearGradient(0, hy - H * 0.35, 0, hy); sg.addColorStop(0, this.opts.colorRhythm + 'cc'); sg.addColorStop(1, this.opts.colorLead + '88');
      g.fillStyle = sg; g.globalAlpha = 0.55 + P * 0.25; g.beginPath(); g.arc(W / 2, hy, H * 0.3, Math.PI, 0); g.fill();
      g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 1;
      const off = (st.t * (0.25 + speed * 10)) % 1;
      for (let i = 0; i < 12; i++) { const p = ((i + off) / 12) ** 2.2, y = hy + p * (H - hy); g.globalAlpha = 0.15 + p * 0.5 + P * 0.15; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let i = -10; i <= 10; i++) { g.globalAlpha = 0.25; g.beginPath(); g.moveTo(W / 2 + i * 8, hy); g.lineTo(W / 2 + i * W * 0.11, H); g.stroke(); } g.globalAlpha = 1;
    };
    const waves = () => {
      for (let k = 0; k < 4; k++) {
        const amp = H * (0.04 + 0.03 * k) * (1 + P * 1.2), base = H * (0.55 + k * 0.1);
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, base + Math.sin(x * 0.012 * (1 + k * 0.3) + st.t * (0.6 + k * 0.35)) * amp + Math.sin(x * 0.005 + st.t * 0.4) * amp * 0.6);
        g.lineTo(W, H); g.closePath(); g.fillStyle = cols[k % 3] + (light ? '22' : '2e'); g.fill();
      }
    };
    const flies = () => {
      if (st.flies.length < 46) st.flies = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), p: rnd() * 6, s: 0.02 + rnd() * 0.05, c: (rnd() * 3) | 0 }));
      for (const f of st.flies) {
        f.x += Math.cos(st.t * 0.4 + f.p) * f.s * dt; f.y += Math.sin(st.t * 0.5 + f.p * 1.7) * f.s * dt - speed * 0.12 * dt; if (f.y < -0.05) f.y = 1.05; f.x = (f.x + 1) % 1;
        const a = (0.35 + 0.5 * Math.abs(Math.sin(st.t * 1.2 + f.p))) * (0.6 + P * 0.8), r = 3 + P * 4;
        const rg = g.createRadialGradient(f.x * W, f.y * H, 0, f.x * W, f.y * H, r * 3); rg.addColorStop(0, cols[f.c] + 'cc'); rg.addColorStop(1, cols[f.c] + '00');
        g.globalAlpha = Math.min(1, a); g.fillStyle = rg; g.fillRect(f.x * W - r * 3, f.y * H - r * 3, r * 6, r * 6);
      } g.globalAlpha = 1;
    };
    const notes = () => {
      if (st.notes.length < 22) st.notes = Array.from({ length: 22 }, () => ({ x: rnd(), y: rnd(), s: 0.03 + rnd() * 0.06, z: 14 + rnd() * 26, g: rnd() < 0.5 ? '♪' : '♫', p: rnd() * 6, c: (rnd() * 3) | 0 }));
      g.textAlign = 'center';
      for (const n of st.notes) {
        n.y -= (n.s + speed * 0.6) * dt * (1 + P); if (n.y < -0.1) { n.y = 1.1; n.x = rnd(); }
        g.globalAlpha = (light ? 0.22 : 0.3) + P * 0.25; g.fillStyle = cols[n.c]; g.font = `${n.z * (1 + P * 0.25)}px serif`;
        g.fillText(n.g, (n.x + Math.sin(st.t * 0.8 + n.p) * 0.03) * W, n.y * H);
      } g.globalAlpha = 1;
    };
    const eq = () => { // equalizer bars; hits kick the bar nearest the struck string
      const n = Math.max(16, Math.floor(W / 22)); if (st.bars.length !== n) st.bars = new Array(n).fill(0);
      if (this.lastHitX != null) { const i = Math.min(n - 1, Math.floor((this.lastHitX / W) * n)); for (let d = -2; d <= 2; d++) if (st.bars[i + d] !== undefined) st.bars[i + d] = Math.max(st.bars[i + d], 1 - Math.abs(d) * 0.25); this.lastHitX = null; }
      const w = W / n;
      for (let i = 0; i < n; i++) {
        st.bars[i] = Math.max(0.04 + 0.03 * Math.sin(st.t * 2 + i), st.bars[i] - dt * 0.9);
        const h = st.bars[i] * H * 0.7; g.fillStyle = cols[i % 3]; g.globalAlpha = 0.28 + st.bars[i] * 0.4; g.fillRect(i * w + 2, H - h, w - 4, h);
      } g.globalAlpha = 1;
    };
    const layers = { aurora: [aurora, stars], stars: [stars], warp: [aurora, warp], synthwave: [synth], waves: [waves], fireflies: [aurora, flies], notes: [aurora, notes], equalizer: [eq], mix: [aurora, waves, flies, notes] };
    for (const fn of layers[style] || layers.aurora) fn();
  }

  fingerBadge(g, n, cx, cy, r) {
    g.save(); g.shadowBlur = 0; g.globalAlpha = 1;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, Math.max(r, 7), 0, 6.2832); g.fill();
    g.strokeStyle = 'rgba(5,10,25,.7)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#0b1020'; g.font = `800 ${Math.max(10, r * 1.35)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), cx, cy + 0.5); g.restore();
  }

  label(e) {
    if (this.opts.labels === 'off') return '';
    if (this.opts.labels === 'names') return noteName(e.midi);
    return String(e.f ?? 0);
  }
  /** Lead / rhythm colour. */
  color(part) { return part === 'rhythm' ? this.opts.colorRhythm : this.opts.colorLead; }

  /** Where midi is played right now: the nearest event that wants it, else the lowest-fret position on the neck. */
  posFor(midi) {
    const p = this.p; let best = null;
    for (const e of p.events) { if (e.midi === midi && e.s && (!best || Math.abs(e.t - p.pos) < Math.abs(best.t - p.pos))) best = e; }
    if (best && Math.abs(best.t - p.pos) < 1.5) return { s: best.s, f: best.f };
    return positionsFor(midi, this.tuning)[0] || { s: 1, f: 0 };
  }

  holdKey(s, f) { return s * 100 + f; }
  down(midi, s, f) {
    if (s == null) ({ s, f } = this.posFor(midi));
    const k = this.holdKey(s, f), h = this.held.get(k);
    if (h) h.n++; else this.held.set(k, { n: 1, midi, s, f });
    this.onPress(midi, s, f);
  }
  up(midi, s, f) {
    if (s == null) { for (const h of this.held.values()) if (h.midi === midi) { s = h.s; f = h.f; break; } if (s == null) return; }
    const k = this.holdKey(s, f), h = this.held.get(k); if (!h) return;
    if (--h.n <= 0) { this.held.delete(k); this.onRelease(midi, s, f); }
  }
  /** String/fret under the pointer (strip only; while dragging, anywhere below the hit line, clamped to the neck). */
  posAtPointer(ev, dragging = false) {
    const r = this.c.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    if (y < this.hitY) return null;
    let lane = Math.floor((x - this.x0) / this.lw);
    if (lane < 0 || lane >= STRINGS) { if (!dragging) return null; lane = Math.max(0, Math.min(STRINGS - 1, lane)); }
    const row = Math.max(0, Math.min(this.nFrets, Math.floor((y - this.hitY) / this.rh)));
    const s = STRINGS - lane, f = row === 0 ? 0 : this.fLo + row - 1;
    return { s, f, midi: midiAt(s, f, this.tuning) };
  }

  /** Flash a pressed/auto-played note on the strip. Position comes from the caller or is looked up. */
  press(midi, part, s, f) {
    if (s == null) ({ s, f } = this.posFor(midi));
    this.pressed.set(this.holdKey(s, f), { until: performance.now() + 260, part, s, f });
  }

  /** Hit effect on string s. grade scales intensity (perfect > good > bad). Style from opts.hitFx. */
  burst(s, color, grade = 'perfect') {
    this.hitPulse = 1; if (!this.lw) return; const cx = this.laneX(s); this.lastHitX = cx;
    if (!this.opts.vfx) return;
    const y = this.hitY, kw = this.lw * 0.7;
    const k = grade === 'perfect' ? 1 : grade === 'good' ? 0.7 : 0.4; const rnd = Math.random;
    const palette = [color, this.opts.colorLead, this.opts.colorRhythm, '#ffffff', '#fbbf24'];
    const styles = { sparks: this.fxSparks, ripples: this.fxRipples, fireworks: this.fxFireworks, beam: this.fxBeam, confetti: this.fxConfetti, shockwave: this.fxShock, stars: this.fxStars };
    let pick = this.opts.hitFx || 'mix';
    if (pick === 'off') return;
    if (pick === 'mix') { const all = Object.keys(styles); pick = grade === 'perfect' ? 'combo' : all[(rnd() * all.length) | 0]; }
    const run = (name) => styles[name].call(this, cx, y, kw, color, k, palette);
    if (pick === 'combo') { run('ripples'); run('sparks'); run('beam'); if (rnd() < 0.5) run('stars'); } else run(pick);
  }

  fxSparks(cx, y, kw, color, k) {
    for (let i = 0; i < 10 + 22 * k; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 170 * (0.6 + k);
      this.parts.push({ x: cx, y, vx: Math.cos(a) * s, vy: -Math.abs(Math.sin(a)) * s - 40, life: 0.7 + Math.random() * 0.4, age: 0, color, size: 3 });
    }
  }
  fxRipples(cx, y, kw, color, k) {
    for (let i = 0; i < 2; i++) this.fx.push({ kind: 'ring', x: cx, y, age: -i * 0.12, life: 0.75, r: 50 + 70 * k, color, w: 3 });
  }
  fxFireworks(cx, y, kw, color, k, pal) {
    const bx = cx + (Math.random() - 0.5) * 40, by = y - 70 - Math.random() * 90 * k, n = 18 + 18 * k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = 70 + Math.random() * 90 * (0.6 + k);
      this.parts.push({ x: bx, y: by, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.9 + Math.random() * 0.3, age: 0, color: pal[i % pal.length], size: 2.4, trail: true, grav: 140 });
    }
    this.fx.push({ kind: 'flash', x: bx, y: by, age: 0, life: 0.25, r: 36 + 30 * k, color });
  }
  fxBeam(cx, y, kw, color, k) { this.fx.push({ kind: 'beam', x: cx, y, w: kw * (0.9 + 0.5 * k), age: 0, life: 0.55, h: y * (0.55 + 0.45 * k), color }); }
  fxConfetti(cx, y, kw, color, k, pal) {
    for (let i = 0; i < 12 + 22 * k; i++) {
      this.parts.push({ x: cx + (Math.random() - 0.5) * 30, y: y - 10, vx: (Math.random() - 0.5) * 220, vy: -140 - Math.random() * 260 * (0.6 + k), life: 1.4 + Math.random() * 0.6, age: 0, color: pal[(Math.random() * pal.length) | 0], size: 5, rect: true, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12, grav: 420 });
    }
  }
  fxShock(cx, y, kw, color, k) { this.fx.push({ kind: 'shock', x: cx, y, age: 0, life: 0.5, color, k }); }
  fxStars(cx, y, kw, color, k) {
    for (let i = 0; i < 4 + 6 * k; i++) {
      this.parts.push({ x: cx + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 90, vy: -90 - Math.random() * 150, life: 1 + Math.random() * 0.4, age: 0, color, size: 7 + Math.random() * 5, star: true, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 5, grav: 60 });
    }
  }

  /** Combo milestone: big banner + full-width shockwave. */
  milestone(combo) {
    this.fx.push({ kind: 'shock', x: this.W / 2, y: this.hitY, age: 0, life: 0.7, color: this.opts.colorLead, k: 1.5 });
    this.fx.push({ kind: 'banner', text: `${combo} COMBO!`, age: 0, life: 1.1, color: '#fbbf24' });
  }
  /** Missed note: a red flash on the hit line. */
  missFx(s) { if (this.opts.vfx && this.lw) this.fx.push({ kind: 'miss', x: this.laneX(s), y: this.hitY, age: 0, life: 0.35, w: this.lw * 0.7 }); }

  pop(text, s, color) {
    this.pops.push({ text, x: this.lw ? this.laneX(s) : this.W / 2, y: this.hitY - 20, age: 0, color });
  }

  /** The neck: wood, fret wires, inlays, fret numbers, strings, and the dots for held / expected notes. */
  drawNeck(g, p, now) {
    const { x0, LW, lw, rh, hitY, nFrets } = this; const tun = this.tuning;
    const wood = g.createLinearGradient(0, hitY, 0, this.H); wood.addColorStop(0, '#3a2a1c'); wood.addColorStop(1, '#2a1d12');
    g.fillStyle = wood; g.fillRect(x0, hitY, LW, this.kh);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x0, hitY, LW, rh); // open-string row (the nut): tinted so it reads as "no finger"
    for (let r = 1; r <= nFrets; r++) {
      const f = this.fLo + r - 1, y = hitY + r * rh;
      if (INLAY.has(f)) { // dot inlays (double at 12 and 24)
        g.fillStyle = 'rgba(255,255,255,.22)'; const cy = y - rh / 2, rr = Math.min(rh * 0.2, 6);
        if (f % 12 === 0) { for (const k of [1.5, 4.5]) { g.beginPath(); g.arc(x0 + k * lw, cy, rr, 0, 6.2832); g.fill(); } }
        else { g.beginPath(); g.arc(x0 + 3 * lw, cy, rr, 0, 6.2832); g.fill(); }
      }
      g.fillStyle = 'rgba(203,213,225,.85)'; g.fillRect(x0, y - 1, LW, 2); // fret wire
      if (this.opts.labels !== 'off') { g.fillStyle = 'rgba(226,232,240,.75)'; g.font = `600 ${Math.min(12, rh * 0.5)}px system-ui`; g.textAlign = 'left'; g.fillText(String(f), x0 + 4, y - rh / 2); g.textAlign = 'center'; }
    }
    g.fillStyle = '#e2e8f0'; g.fillRect(x0, hitY - 1, LW, 3); // nut
    for (let s = STRINGS; s >= 1; s--) {
      const cx = this.laneX(s);
      g.fillStyle = s >= 3 ? WOUND : PLAIN; const th = 0.8 + (s - 1) * 0.55;
      g.fillRect(cx - th / 2, hitY, th, this.kh);
      g.fillStyle = 'rgba(226,232,240,.9)'; g.font = `700 ${Math.min(13, rh * 0.55)}px system-ui`; g.fillText(noteName(tun[STRINGS - s]), cx - lw * 0.3, hitY + rh / 2);
    }
    // dots: held / pressed (solid) and expected (ring, solid while the lesson waits), with finger badges
    const R = Math.min(rh * 0.42, lw * 0.3);
    const dot = (s, f, col, solid, alpha = 1, finger = 0) => {
      const cx = this.laneX(s), cy = this.rowY(f); g.globalAlpha = alpha;
      if (solid) { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.fill(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.stroke(); }
      else { g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.stroke(); }
      if (this.opts.fingers && finger) this.fingerBadge(g, finger, cx, cy, Math.min(10, R * 0.75));
      g.globalAlpha = 1;
    };
    for (const e of this.hints || []) {
      const near = Math.max(0, 1 - Math.max(0, e.t - p.pos)); const wait = p.waiting && Math.abs(e.t - p.pos) < 0.02;
      dot(e.s, e.f, this.color(e.part), wait, wait ? 1 : 0.25 + 0.55 * near, e.finger);
    }
    for (const h of this.held.values()) dot(h.s, h.f, this.opts.colorLead, true, this.inWindow(h.f) ? 1 : 0.6);
    for (const [k, pr] of this.pressed) { if (pr.until <= now) { this.pressed.delete(k); continue; } if (!this.held.has(k)) dot(pr.s, pr.f, this.color(pr.part), true, Math.min(1, (pr.until - now) / 160)); }
  }

  draw(dt) {
    const g = this.g, p = this.p; if (!this.W || !p.sheet) return;
    g.clearRect(0, 0, this.W, this.H);
    const css = getComputedStyle(document.documentElement);
    const bg = css.getPropertyValue('--stage').trim() || '#0b1020';
    const grad = g.createLinearGradient(0, 0, 0, this.hitY); grad.addColorStop(0, bg); grad.addColorStop(1, css.getPropertyValue('--stage2').trim() || '#121a33');
    g.fillStyle = grad; g.fillRect(0, 0, this.W, this.hitY);
    if (this.opts.bg) this.drawBackground(g, dt, css);
    this.followFrets();
    // string lanes: a faint string line in each lane, separators between them
    const lw = this.lw;
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(this.x0, 0, this.LW, this.hitY);
    for (let s = STRINGS; s >= 1; s--) {
      const cx = this.laneX(s); g.fillStyle = s >= 3 ? 'rgba(214,179,106,.22)' : 'rgba(226,232,240,.2)'; const th = 1 + (s - 1) * 0.45; g.fillRect(cx - th / 2, 0, th, this.hitY);
    }
    g.strokeStyle = 'rgba(128,150,200,.14)'; g.lineWidth = 1;
    for (let i = 0; i <= STRINGS; i++) { const x = this.x0 + i * lw; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, this.hitY); g.stroke(); }
    const ppb = this.hitY / p.settings.lookahead;
    // notes
    const hints = []; this.hints = hints;
    for (const e of p.events) {
      if (e.req && e.state === 'pending' && e.t - p.pos < 1.0 && e.t >= p.pos - 0.3 && e.f != null) hints.push(e);
      const bottom = this.hitY - (e.t - p.pos) * ppb; const top = bottom - Math.max(e.d * ppb, 14);
      if (top > this.hitY || bottom < -10) continue;
      if (e.state === 'hit' || e.state === 'auto') { if (bottom < this.hitY + 4 && p.pos > e.t + e.d) continue; }
      const w = Math.min(lw * 0.64, 64); const x = this.laneX(e.s ?? 1) - w / 2;
      const col = this.color(e.part); const b = Math.min(bottom, this.hitY); const h = b - top;
      g.globalAlpha = e.state === 'missed' ? 0.4 : e.req ? 1 : 0.6;
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = e.req ? 12 : 0;
      g.beginPath(); g.roundRect(x, top, w, Math.max(h, 4), 6); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.stroke(); // outline keeps dimmed notes readable on dark backgrounds
      const fin = this.opts.fingers && e.finger && w > 14 && h > 14;
      const lab = this.label(e);
      if (lab && w > 16 && h > 16 && !(fin && h < 34)) {
        g.fillStyle = 'rgba(5,10,25,.92)'; g.font = `800 ${Math.min(17, Math.max(11, w * 0.34))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.fillText(lab, x + w / 2, b - 6);
      }
      if (fin) this.fingerBadge(g, e.finger, x + w / 2, Math.min(top + 12, b - 11), Math.min(10, w * 0.4));
      if (e.lyric && top > 14) { g.fillStyle = css.getPropertyValue('--text').trim() || '#fff'; g.font = '600 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(e.lyric, x + w / 2, top - 5); }
      g.globalAlpha = 1;
    }
    // hit line glow
    g.fillStyle = p.waiting ? 'rgba(250,204,21,.9)' : (css.getPropertyValue('--accent').trim() || '#22d3ee');
    g.fillRect(0, this.hitY - 2, this.W, 2);
    this.drawNeck(g, p, performance.now());
    g.textBaseline = 'alphabetic';
    // particles (sparks, confetti, stars, firework trails)
    for (const q of this.parts) { q.age += dt; q.px = q.x; q.py = q.y; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav ?? 360) * dt; if (q.spin) q.rot += q.spin * dt; }
    this.parts = this.parts.filter((q) => q.age < q.life);
    for (const q of this.parts) {
      g.globalAlpha = Math.max(0, 1 - q.age / q.life); g.fillStyle = q.color; g.strokeStyle = q.color;
      if (q.trail) { g.lineWidth = q.size; g.beginPath(); g.moveTo(q.px, q.py); g.lineTo(q.x, q.y); g.stroke(); }
      else if (q.star) { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? q.size * 0.45 : q.size; const an = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); g.fill(); g.restore(); }
      else if (q.rect) { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); g.restore(); }
      else g.fillRect(q.x, q.y, q.size || 3, q.size || 3);
    }
    g.globalAlpha = 1;
    // shaped effects: rings, beams, shockwaves, flashes, banners, misses
    for (const f of this.fx) f.age += dt;
    this.fx = this.fx.filter((f) => f.age < f.life);
    for (const f of this.fx) {
      if (f.age < 0) continue; const p = f.age / f.life, ease = 1 - (1 - p) * (1 - p);
      if (f.kind === 'ring') { g.globalAlpha = 1 - p; g.strokeStyle = f.color; g.lineWidth = f.w * (1 - p) + 1; g.beginPath(); g.arc(f.x, f.y, f.r * ease, 0, Math.PI * 2); g.stroke(); }
      else if (f.kind === 'beam') { const gr = g.createLinearGradient(0, f.y, 0, f.y - f.h); gr.addColorStop(0, f.color + 'ee'); gr.addColorStop(1, f.color + '00'); g.globalAlpha = (1 - p) * 0.9; g.fillStyle = gr; g.fillRect(f.x - f.w / 2, f.y - f.h, f.w, f.h); }
      else if (f.kind === 'shock') { const half = (f.k >= 1.5 ? this.W : 260 * f.k) * ease; const gr = g.createLinearGradient(f.x - half, 0, f.x + half, 0); gr.addColorStop(0, f.color + '00'); gr.addColorStop(0.5, f.color + 'ff'); gr.addColorStop(1, f.color + '00'); g.globalAlpha = 1 - p; g.fillStyle = gr; g.fillRect(f.x - half, f.y - 3 - 6 * (1 - p), half * 2, 6 + 6 * (1 - p)); }
      else if (f.kind === 'flash') { const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); rg.addColorStop(0, '#ffffffcc'); rg.addColorStop(1, f.color + '00'); g.globalAlpha = 1 - p; g.fillStyle = rg; g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
      else if (f.kind === 'banner') { g.globalAlpha = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8; g.fillStyle = f.color; g.textAlign = 'center'; g.font = `800 ${28 + 18 * (1 - p)}px system-ui`; g.shadowColor = f.color; g.shadowBlur = 18; g.fillText(f.text, this.W / 2, this.hitY * 0.42 - 20 * p); g.shadowBlur = 0; }
      else if (f.kind === 'miss') { g.globalAlpha = (1 - p) * 0.9; g.fillStyle = '#f87171'; g.fillRect(f.x - f.w / 2, f.y - 4, f.w, 4 + 10 * p); }
    }
    g.globalAlpha = 1;
    for (const q of this.pops) { q.age += dt; q.y -= 40 * dt; }
    this.pops = this.pops.filter((q) => q.age < 0.9);
    g.textAlign = 'center'; g.font = '700 16px system-ui';
    for (const q of this.pops) { g.globalAlpha = 1 - q.age / 0.9; g.fillStyle = q.color; g.fillText(q.text, q.x, q.y); }
    g.globalAlpha = 1;
  }
}
