import { assignPositions, tuningMidi } from '../shared/fretboard.js';

/** Lesson clock + judging. Modes: 'wait' (clock stops until required notes are played) and 'follow' (play-along). */
export const GRADES = { perfect: 100, good: 60, bad: 20 };

export class Player {
  constructor(synth) {
    this.synth = synth;
    this.settings = { speed: 1, mode: 'wait', parts: 'both', backing: true, check: 'pitch', lookahead: 4 };
    this.sheet = null; this.events = []; this.loop = null; this.demo = false; // loop = {a,b} in beats; demo = whole sheet plays itself, no judging
    this.onGrade = () => {}; this.onFinish = () => {}; this.onKey = () => {}; this.onBeat = () => {}; this.lastBeat = -99;
    this.reset();
  }

  reset() {
    this.pos = -2; this.running = false; this.finished = false; this.waiting = false;
    this.heard = new Map(); this.lastAny = 0; this.waitStart = 0;
    this.stats = { perfect: 0, good: 0, bad: 0, missed: 0, wrong: 0, score: 0, combo: 0, maxCombo: 0 };
    for (const e of this.events) { e.state = 'pending'; e.grade = null; }
  }

  load(sheet) {
    this.sheet = sheet;
    this.events = sheet.tracks.flatMap((tr) => tr.notes.map((n) => ({ ...n, part: tr.part, state: 'pending', grade: null })))
      .sort((a, b) => a.t - b.t || a.midi - b.midi);
    this.tuning = tuningMidi(sheet.tuning); // fretboard positions (string/fret) + fretting fingers
    assignPositions(this.events, this.tuning);
    this.applySettings({});
    this.reset();
  }

  applySettings(patch) {
    Object.assign(this.settings, patch);
    const h = this.settings.parts;
    for (const e of this.events) e.req = h === 'both' || e.part === h;
    // Switching parts mid-song: notes of the part you now have to play that were already auto-played as backing
    // (at the hit line, or just inside the follow-mode timing window) become playable again instead of being skipped.
    if (this.sheet && this.events.length) {
      const margin = this.settings.mode === 'follow' ? 0.4 * (this.sheet.bpm / 60) * this.settings.speed : 0;
      for (const e of this.events) if (e.state === 'auto' && e.req && e.t >= this.pos - margin - 1e-6) { e.state = 'pending'; e.grade = null; }
      this.waiting = false; // re-evaluated on the next frame
    }
  }

  get total() { return this.events.filter((e) => e.req).length; }
  get accuracy() {
    const s = this.stats; const t = this.total || 1;
    return (s.perfect + s.good * 0.7 + s.bad * 0.3) / t;
  }
  get stars() { const a = this.accuracy; return a >= 0.95 ? 5 : a >= 0.85 ? 4 : a >= 0.7 ? 3 : a >= 0.5 ? 2 : a > 0 ? 1 : 0; }
  get bps() { return (this.sheet.bpm / 60) * this.settings.speed; }

  /** Set (or clear with null) the practice loop, in beats. */
  setLoop(a, b) { this.loop = a != null && b != null && b - a >= 1 ? { a, b } : null; }
  start() { if (this.finished) { this.reset(); } this.running = true; this.synth?.resume(); }
  pause() { this.running = false; }
  restart() { this.reset(); this.running = true; }

  update(dt) {
    if (!this.running || !this.sheet) return;
    const adv = dt * this.bps; const before = this.pos;
    const wait = this.settings.mode === 'wait' && !this.demo;
    if (this.demo) { this.pos += adv; this.autoplay(); }
    else if (wait) {
      const next = this.events.find((e) => e.req && e.state === 'pending');
      if (next && this.pos + adv >= next.t) {
        this.pos = next.t;
        if (!this.waiting) { this.waiting = true; this.waitStart = performance.now(); }
        this.autoplay();
        this.checkWait(next.t);
      } else { this.waiting = false; this.pos += adv; this.autoplay(); }
    } else {
      this.pos += adv; this.autoplay();
      const win = 0.4 * this.bps;
      for (const e of this.events) {
        if (e.req && e.state === 'pending' && this.pos - e.t > win) this.grade(e, 'missed');
      }
    }
    if (this.loop && this.pos >= this.loop.b) { // A-B loop: jump back and make the section playable again
      this.pos = this.loop.a; this.waiting = false; this.lastBeat = -99;
      for (const e of this.events) if (e.t >= this.loop.a && e.t < this.loop.b) { e.state = 'pending'; e.grade = null; }
    }
    if (Math.floor(this.pos) > Math.floor(before) && this.pos !== before) this.onBeat(Math.floor(this.pos), Math.floor(this.pos) % (this.sheet.timeSig?.[0] || 4) === 0); // metronome tick on each beat that actually advanced
    if (this.pos > this.sheet.duration + 1) { this.running = false; this.finished = true; this.onFinish(this); }
  }

  // Non-required notes (the other part / backing) sound by themselves; required ones are the player's job.
  autoplay() {
    for (const e of this.events) {
      if (e.t > this.pos) break;
      if (e.state !== 'pending') continue;
      if (!e.req || this.demo) {
        e.state = 'auto';
        if (this.settings.backing || this.demo) this.synth?.noteOn(e.midi, this.demo ? 0.8 : 0.6, e.d / this.bps);
        this.onKey(e.midi, 'auto');
      }
    }
  }

  grade(e, g) {
    e.state = g === 'missed' ? 'missed' : 'hit'; e.grade = g;
    const s = this.stats; s[g]++;
    if (g === 'missed' || g === 'bad') s.combo = g === 'bad' ? 0 : 0; else s.combo++;
    if (g !== 'missed') s.score += Math.round(GRADES[g] * (1 + Math.floor(s.combo / 10) * 0.1));
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    this.onGrade(e, g);
  }

  /** Input from mic / screen keys / MIDI. midi may be null for rhythm-only onsets. */
  noteOn(midi, source = 'mic') {
    if (!this.sheet || this.demo) return;
    const now = performance.now();
    if (midi != null) { this.heard.set(midi, now); if (source !== 'mic' && source !== 'held') this.synth?.noteOn(midi, 0.8, 1); this.onKey(midi, source); }
    this.lastAny = now;
    if (!this.running) return;
    if (this.settings.mode === 'wait') { if (this.waiting) this.checkWait(this.pos); return; }
    // follow mode: match nearest pending required note in time
    const rhythm = this.settings.check === 'rhythm' || midi == null;
    let best = null; let bestDt = 1e9;
    for (const e of this.events) {
      if (!e.req || e.state !== 'pending') continue;
      if (!rhythm && e.midi !== midi) continue;
      const dt = Math.abs(this.pos - e.t) / this.bps;
      if (dt < bestDt) { best = e; bestDt = dt; }
    }
    if (best && bestDt <= 0.4) this.grade(best, bestDt <= 0.1 ? 'perfect' : bestDt <= 0.22 ? 'good' : 'bad');
    else if (midi != null) this.stats.wrong++;
  }

  /** Notes the lesson wants right now (wait: the current group; follow: inside the timing window). The mic lowers its bar for these. */
  expectedNow() {
    if (!this.running || this.demo || !this.sheet) return null;
    const lo = this.pos - 0.5 * this.bps, hi = this.pos + 0.5 * this.bps; const s = new Set();
    for (const e of this.events) { if (e.t > hi) break; if (e.req && e.state === 'pending' && e.t >= lo) s.add(e.midi); }
    return s;
  }

  checkWait(t) {
    const group = this.events.filter((e) => e.req && e.state === 'pending' && Math.abs(e.t - t) < 0.02);
    if (!group.length) return;
    const since = this.waitStart - 700; // chord strings rarely ring together and the FFT window lags ~0.3 s
    const rhythm = this.settings.check === 'rhythm';
    const heardN = group.filter((e) => (this.heard.get(e.midi) ?? 0) >= since).length;
    // big chords on a real guitar: one quiet/muted string is forgiven once the player has clearly tried for 1.5 s
    const ok = rhythm ? this.lastAny >= since : heardN === group.length || (group.length >= 4 && heardN >= group.length - 1 && performance.now() - this.waitStart > 1500);
    if (!ok) return;
    const lat = performance.now() - this.waitStart;
    const g = lat < 1500 ? 'perfect' : lat < 4000 ? 'good' : 'bad';
    for (const e of group) this.grade(e, g);
    this.waiting = false;
  }
}
