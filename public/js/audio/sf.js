// SoundFont (.sf2/.sf3) playback via the vendored SpessaSynth AudioWorklet synth (Apache-2.0, see public/vendor/spessasynth).
// Real VST plugins cannot run in a browser, so SoundFonts are the supported way to change the sound.
import { synth } from './shared.js';
import { store } from '../ui/store.js';
import { API_BASE } from '../config.js';

// instrument key (see synth.js) -> MIDI channel + General MIDI program (24 nylon, 25 steel, 27 clean electric, 29 overdriven, 32 acoustic bass, 81 lead, 46 harp)
const CHANNELS = { guitar: [0, 24], steel: [1, 25], clean: [2, 27], overdrive: [3, 29], bass: [4, 32], lead: [5, 81], pluck: [6, 46] };
let lib = null, engine = null, loaded = null, loading = null; // `loaded` = the bank file in memory (several manifest options can share one file)

const idb = () => new Promise((res, rej) => { const r = indexedDB.open('gitarista-soundfonts', 1); r.onupgradeneeded = () => r.result.createObjectStore('banks'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('banks', mode); const q = fn(t.objectStore('banks')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
export const userBanks = async () => { try { return (await tx('readonly', (s) => s.getAllKeys())) || []; } catch { return []; } };
export const saveUserBank = (name, buf) => tx('readwrite', (s) => s.put(buf, name));
export const deleteUserBank = (name) => tx('readwrite', (s) => s.delete(name));
const readUserBank = (name) => tx('readonly', (s) => s.get(name));

export async function manifest() {
  try { const r = await fetch(`${API_BASE}/soundfonts/manifest.json`, { cache: 'no-cache' }); return r.ok ? (await r.json()).banks : []; } catch { return []; }
}

class Engine {
  constructor(ws, ctx) { this.ws = ws; this.ctx = ctx; this.ready = false; }
  channel(instrument) { return (CHANNELS[instrument] || CHANNELS.guitar)[0]; }
  setPrograms(program = null) { for (const [k, [ch, prog]] of Object.entries(CHANNELS)) this.ws.programChange(ch, k === 'guitar' && program != null ? program : prog); } // `program` (from the manifest option) picks the main guitar sound
  noteOn(midi, vel = 0.8, dur = 1, when = 0, instrument = 'guitar') {
    const ch = this.channel(instrument), time = this.ctx.currentTime + Math.max(0, when), v = Math.max(1, Math.min(127, Math.round(vel * 127)));
    this.ws.noteOn(ch, midi, v, { time }); this.ws.noteOff(ch, midi, { time: time + Math.max(0.05, dur) });
  }
  hold(midi, vel = 0.85, instrument = 'guitar') {
    const ch = this.channel(instrument); this.ws.noteOn(ch, midi, Math.round(vel * 127));
    return { release: () => this.ws.noteOff(ch, midi) };
  }
  stopAll() { this.ws.stopAll?.(); }
}

async function ensureEngine() {
  if (engine) return engine;
  synth.init();
  lib ||= await import('../../vendor/spessasynth/spessasynth.bundle.js');
  await synth.ctx.audioWorklet.addModule('vendor/spessasynth/spessasynth_processor.min.js');
  const ws = new lib.WorkletSynthesizer(synth.ctx); ws.connect(synth.master); await ws.isReady;
  return (engine = new Engine(ws, synth.ctx));
}

/** Choose the sound: 'builtin', a manifest bank id, or 'user:<file name>'. onStatus(text) reports progress. */
export async function setSound(id, onStatus = () => {}) {
  if (!id || id === 'builtin') { synth.setEngine(null); store.setSetting('soundBank', 'builtin'); onStatus('Built-in guitar'); return null; }
  if (loading) await loading.catch(() => {});
  loading = (async () => {
    const eng = await ensureEngine();
    let key = id, program = null, file = null;
    if (id.startsWith('user:')) file = id.slice(5);
    else {
      const b = (await manifest()).find((x) => x.id === id); if (!b) throw new Error('Unknown SoundFont (run: npm run soundfonts)');
      key = b.file; file = b.file; program = Number.isInteger(b.program) ? b.program : null;
      if (loaded !== key) onStatus(`Downloading ${b.name} (${(b.size / 1e6).toFixed(0)} MB, cached after the first time)…`);
    }
    if (loaded !== key) {
      let buf;
      if (id.startsWith('user:')) { onStatus('Loading your SoundFont…'); buf = await readUserBank(file); if (!buf) throw new Error('Saved SoundFont not found'); }
      else buf = await (await fetch(`${API_BASE}/soundfonts/${file}`)).arrayBuffer();
      onStatus('Preparing instruments…');
      await eng.ws.soundBankManager.addSoundBank(buf, 'main'); // same id replaces the previous bank
      loaded = key;
    }
    eng.setPrograms(program); // options that share one file only change the guitar program
    synth.setEngine(eng); store.setSetting('soundBank', id); onStatus('Ready');
    return eng;
  })();
  try { return await loading; } finally { loading = null; }
}

export const currentSound = () => store.get().settings.soundBank || 'builtin';
