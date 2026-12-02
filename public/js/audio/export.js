// Offline render + MP3 / WAV / MIDI export. Runs fully in the browser (works in Electron/APK too).
import { Synth, scheduleTracks, playLesson } from './synth.js';

export async function renderProject(project, sampleRate = 44100) {
  const secs = (Math.max(0, ...project.tracks.flatMap((t) => t.notes.map((n) => n.t + n.d))) * 60) / project.bpm + 3;
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * sampleRate), sampleRate);
  const synth = new Synth(ctx); synth.setVolume(0.9);
  scheduleTracks(synth, project, 0, 0.05);
  return ctx.startRendering();
}

let lamePromise;
function loadLame() {
  if (window.lamejs?.Mp3Encoder) return Promise.resolve(window.lamejs);
  return (lamePromise ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/lame.min.js';
    s.onload = () => res(window.lamejs); s.onerror = () => rej(new Error('Could not load MP3 encoder')); document.head.append(s);
  }));
}

const toInt16 = (f32) => { const o = new Int16Array(f32.length); for (let i = 0; i < f32.length; i++) { const v = Math.max(-1, Math.min(1, f32[i])); o[i] = v < 0 ? v * 0x8000 : v * 0x7fff; } return o; };

export async function encodeMp3(buffer, kbps = 192) {
  const lame = await loadLame();
  const enc = new lame.Mp3Encoder(2, buffer.sampleRate, kbps);
  const L = toInt16(buffer.getChannelData(0)), R = toInt16(buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0));
  const parts = [];
  for (let i = 0; i < L.length; i += 1152) { const c = enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152)); if (c.length) parts.push(c); }
  const end = enc.flush(); if (end.length) parts.push(end);
  return new Blob(parts, { type: 'audio/mpeg' });
}

export function encodeWav(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate, dv = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([dv], { type: 'audio/wav' });
}

/** Standard MIDI File (format 1, one track per project track). */
export function encodeMidi(project) {
  const ppq = 480; const bytes = [];
  const push = (...a) => bytes.push(...a);
  const vlq = (v) => { const o = [v & 0x7f]; while ((v >>= 7)) o.unshift((v & 0x7f) | 0x80); return o; };
  const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const trk = (events) => { const d = []; let last = 0; for (const [tick, data] of events.sort((a, b) => a[0] - b[0] || (a[1][0] & 0xf0) - (b[1][0] & 0xf0))) { d.push(...vlq(tick - last), ...data); last = tick; } d.push(0, 0xff, 0x2f, 0); return [0x4d, 0x54, 0x72, 0x6b, ...u32(d.length), ...d]; };
  const us = Math.round(60000000 / project.bpm);
  const tracks = [trk([[0, [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255]]])];
  project.tracks.forEach((t, i) => {
    const ch = i % 15 === 9 ? 10 : i % 15; const ev = [];
    for (const n of t.notes) { const a = Math.round(n.t * ppq), b = Math.round((n.t + n.d) * ppq); ev.push([a, [0x90 | ch, n.midi, 90]], [b, [0x80 | ch, n.midi, 0]]); }
    tracks.push(trk(ev));
  });
  push(0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (ppq >> 8) & 255, ppq & 255);
  for (const t of tracks) bytes.push(...t);
  return new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
}

export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Export through the live synth (needed for SoundFont banks, which cannot render offline): plays the project in real time and records it. */
export async function captureProject(project, synth, onTick = () => {}) {
  synth.init(); await synth.resume();
  const ctx = synth.ctx, dest = ctx.createMediaStreamDestination(); synth.master.connect(dest);
  const rec = new MediaRecorder(dest.stream); const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
  const total = (Math.max(0, ...project.tracks.flatMap((t) => t.notes.map((n) => n.t + n.d))) * 60) / project.bpm + 2.5;
  const done = new Promise((r) => { rec.onstop = r; }); rec.start();
  const player = playLesson(synth, project, 0); const t0 = performance.now();
  await new Promise((res) => { const iv = setInterval(() => { const left = Math.max(0, total - (performance.now() - t0) / 1000); onTick(Math.ceil(left)); if (left <= 0) { clearInterval(iv); res(); } }, 500); });
  player.stop(); rec.stop(); await done; synth.master.disconnect(dest);
  const ab = await new Blob(chunks).arrayBuffer();
  return new OfflineAudioContext(2, 1, 44100).decodeAudioData(ab);
}
