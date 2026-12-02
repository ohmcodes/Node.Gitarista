import { Roll } from '../editor/roll.js';
import { playLesson, INSTRUMENTS } from '../audio/synth.js';
import { synth } from '../audio/shared.js';
import { soundPickerHtml, bindSoundPicker } from './soundPicker.js';
import { renderProject, captureProject, encodeMp3, encodeWav, encodeMidi, download } from '../audio/export.js';
import { Recorder } from '../audio/recorder.js';
import { finalizeLesson, blankLesson } from '../shared/lesson.js';
import { store } from './store.js';
import { TUNINGS, DEFAULT_TUNING, MAX_FRET, tuningMidi } from '../shared/fretboard.js';
import { bindKeyboardPanel, bindMidi, keyboardPanelHtml } from '../audio/pckeys.js';
import { esc } from './library.js';

const COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#fb7185', '#a78bfa', '#fbbf24'];
let uid = 0;
const inst = (k) => (k in INSTRUMENTS ? k : Object.keys(INSTRUMENTS)[0]);
const newTrack = (i, name) => ({ id: `t${Date.now().toString(36)}${uid++}`, name: name || `Track ${i + 1}`, instrument: inst(i === 0 ? 'guitar' : i === 1 ? 'bass' : 'lead'), vol: 0.8, mute: false, solo: false, color: COLORS[i % COLORS.length], part: i === 0 ? 'lead' : 'rhythm', notes: [] });
const newProject = () => ({ id: '', title: 'My composition', bpm: 100, timeSig: [4, 4], tuning: DEFAULT_TUNING, tracks: [newTrack(0, 'Melody'), newTrack(1, 'Bass')] });

export async function renderCompose(view, id) {
  const projects = store.get().projects || {};
  const p = id && projects[id] ? structuredClone(projects[id]) : newProject();
  let active = p.tracks[0].id;

  view.innerHTML = `
  <div class="ed-top">
    <div class="ed-meta"><input id="title" value="${esc(p.title)}" style="min-width:220px"><label class="inl">BPM <input id="bpm" type="number" min="30" max="240" value="${p.bpm}" style="width:70px"></label>
      <select id="open"><option value="">Open project…</option>${Object.values(projects).map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}</select></div>
    <div class="row"><button id="play" class="primary">▶ Play</button><button id="rec">● Record</button><button id="save">Save</button>
      <button id="mp3">Export MP3</button><button id="wav">WAV</button><button id="mid">MIDI</button><button id="lesson">Make lesson</button></div>
  </div>
  <div class="comp">
    <div class="tracks panel" id="tracks"></div>
    <div style="min-width:0"><div class="ed-tools row"><label class="inl">Snap <select id="snap"><option value="1">1 beat</option><option value="0.5">1/2</option><option value="0.25" selected>1/4</option><option value="0.125">1/8</option></select></label>
      <label class="inl">Size <select id="rsize"><option value="0.6">60%</option><option value="0.65">65%</option><option value="0.75">75%</option><option value="0.8">80%</option><option value="1" selected>100%</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select></label>
    <label class="inl">Tuning <select id="tuning">${Object.entries(TUNINGS).map(([k, v]) => `<option value="${k}" ${k === (p.tuning || DEFAULT_TUNING) ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
    <label class="inl" title="Fret for new notes. Select a note and type digits to change its fret.">Fret <input id="fret" type="number" min="0" max="${MAX_FRET}" value="0" style="width:60px"></label>
    <button id="rpan" type="button" title="Hand tool: drag to pan (or hold Space, or middle mouse). Ctrl+wheel or pinch = zoom, Shift+wheel = sideways">✋ Pan</button><button id="rfit" type="button" title="Scroll to your notes">Fit</button>
      <label class="inl">Zoom <input id="zoom" type="range" min="24" max="160" value="56"></label>
      <label class="inl" title="Real guitar: play near the microphone. PC keys: use your computer keyboard or a MIDI guitar / controller.">Record with <select id="src"><option value="mic">Real guitar (microphone)</option><option value="keys" selected>PC keys or MIDI guitar</option></select></label>
      <small class="muted" id="msg"></small></div>
      ${soundPickerHtml()}
      ${keyboardPanelHtml()}
      <div id="roll" class="rollwrap"></div></div>
  </div>
  <p class="muted" style="font-size:13px">The roll is a tab (thick low E at the bottom); the PC-key hand position is in the box above. Zoom: ctrl+wheel or pinch · pan: ✋ button, Space-drag or middle mouse. Click a string lane to add notes at the Fret value to the <b>selected track</b>; type digits to change a selected note's fret. <b>Record</b> counts in 4 beats, then captures what you play on the mic / MIDI guitar into the selected track (quantized to the snap). <b>Make lesson</b> merges tracks into a lead / rhythm practice sheet you can edit, practice and share.</p>`;
  const $ = (q) => view.querySelector('#' + q);
  const msg = (t) => { $('msg').textContent = t; };
  bindSoundPicker(view.querySelector('.soundpick'));

  const roll = new Roll($('roll'), p, { onChange: () => {}, onSelect: () => {}, onAudition: (m) => synth.noteOn(m, 0.8, 0.5, 0, cur().instrument), onFret: (f) => { const e = view.querySelector('#fret'); if (e) e.value = f; } });
  roll.opts.ppb = 56; roll.opts.part = active; roll.resize();
  const cur = () => p.tracks.find((t) => t.id === active) || p.tracks[0];

  const paintTracks = () => {
    $('tracks').innerHTML = p.tracks.map((t) => `
      <div class="trk ${t.id === active ? 'on' : ''}" data-id="${t.id}" style="border-left:4px solid ${t.color}">
        <div class="row" style="flex-wrap:nowrap"><input class="tn" value="${esc(t.name)}" style="flex:1;min-width:0"><button class="m ${t.mute ? 'primary' : ''}" title="Mute">M</button><button class="s ${t.solo ? 'primary' : ''}" title="Solo">S</button><button class="x" title="Delete track">✕</button></div>
        <select class="ins">${Object.entries(INSTRUMENTS).map(([k, v]) => `<option value="${k}" ${k === t.instrument ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <label class="inl">Vol <input class="vol" type="range" min="0" max="1" step="0.05" value="${t.vol}"></label>
        <label class="inl">In lesson <select class="hd"><option value="lead" ${t.part === 'lead' ? 'selected' : ''}>Lead</option><option value="rhythm" ${t.part === 'rhythm' ? 'selected' : ''}>Rhythm</option><option value="-" ${t.part === '-' ? 'selected' : ''}>Skip</option></select></label>
        <small class="muted">${t.notes.length} notes</small>
      </div>`).join('') + '<button id="add">+ Add track</button>';
    $('add').onclick = () => { if (p.tracks.length >= 8) return msg('Max 8 tracks'); const t = newTrack(p.tracks.length); p.tracks.push(t); active = t.id; roll.opts.part = active; paintTracks(); roll.draw(); };
    $('tracks').querySelectorAll('.trk').forEach((el) => {
      const t = p.tracks.find((x) => x.id === el.dataset.id);
      el.onclick = (e) => { if (e.target.closest('input,select,button')) return; active = t.id; roll.opts.part = active; paintTracks(); };
      el.querySelector('.tn').oninput = (e) => { t.name = e.target.value; };
      el.querySelector('.ins').onchange = (e) => { t.instrument = e.target.value; synth.noteOn(60, 0.8, 0.6, 0, t.instrument); };
      el.querySelector('.vol').oninput = (e) => { t.vol = +e.target.value; };
      el.querySelector('.hd').onchange = (e) => { t.part = e.target.value; };
      el.querySelector('.m').onclick = () => { t.mute = !t.mute; paintTracks(); };
      el.querySelector('.s').onclick = () => { t.solo = !t.solo; paintTracks(); };
      el.querySelector('.x').onclick = () => { if (p.tracks.length < 2) return msg('Keep at least one track'); if (!confirm(`Delete "${t.name}"?`)) return; p.tracks = p.tracks.filter((x) => x !== t); if (active === t.id) { active = p.tracks[0].id; roll.opts.part = active; } paintTracks(); roll.draw(); };
    });
  };
  paintTracks();

  $('title').onchange = () => { p.title = $('title').value.trim() || 'Untitled'; };
  $('bpm').onchange = () => { p.bpm = Math.min(240, Math.max(30, +$('bpm').value || 100)); };
  $('snap').onchange = () => { roll.opts.snap = +$('snap').value; roll.draw(); };

  // view: size / pan / fit
  $('rsize').onchange = () => { roll.setScale(+$('rsize').value); store.setSetting('rollSize', $('rsize').value); };
  $('rpan').onclick = () => { roll.opts.pan = !roll.opts.pan; $('rpan').classList.toggle('primary', roll.opts.pan); roll.cv.style.cursor = roll.opts.pan ? 'grab' : 'crosshair'; };
  $('rfit').onclick = () => roll.fitToNotes();
  { const sz = store.get().settings.rollSize; if (sz) { $('rsize').value = sz; roll.setScale(+sz); } }
  $('fret').oninput = () => { roll.opts.fret = Math.max(0, Math.min(MAX_FRET, +$('fret').value || 0)); };
  // a new tuning keeps every pitch and re-picks where it is played
  $('tuning').onchange = () => { p.tuning = $('tuning').value; for (const t of p.tracks) for (const n of t.notes) { delete n.s; delete n.f; } roll.resize(); };
  roll.cb.onZoom = (v) => { const z = view.querySelector('#zoom'); if (z) z.value = Math.round(v); };

  $('zoom').oninput = () => { roll.opts.ppb = +$('zoom').value; roll.resize(); };
  $('open').onchange = () => { if ($('open').value) location.hash = `#/compose/${$('open').value}`; };
  // keep the roll's note counts fresh
  const refresh = setInterval(() => { $('tracks').querySelectorAll('.trk small').forEach((el, i) => { el.textContent = `${p.tracks[i]?.notes.length ?? 0} notes`; }); }, 800);

  // playback
  let player = null, raf = 0;
  const stop = () => { player?.stop(); player = null; cancelAnimationFrame(raf); roll.playhead = null; roll.draw(); $('play').textContent = '▶ Play'; };
  const total = () => Math.max(0, ...p.tracks.flatMap((t) => t.notes.map((n) => n.t + n.d)));
  $('play').onclick = () => {
    if (player) return stop(); if (recorder.active) return;
    if (!total()) return msg('Add or record some notes first');
    player = playLesson(synth, p, 0); $('play').textContent = '■ Stop'; const end = total();
    const tick = () => { if (!player) return; const b = player.beat(); roll.playhead = b; const x = b * roll.opts.ppb; if (x > roll.scroll.scrollLeft + roll.scroll.clientWidth - 40) roll.scroll.scrollLeft = x - 80; roll.draw(); if (b > end + 1) return stop(); raf = requestAnimationFrame(tick); };
    tick();
  };

  // recording (shared Recorder): real guitar via microphone, or PC keys / MIDI guitar
  const recorder = new Recorder({
    synth, getBpm: () => p.bpm, getSnap: () => roll.opts.snap, getTrack: () => cur(),
    onFrame: (b, counting) => { roll.playhead = Math.max(0, b); msg(counting ? `Count-in… ${Math.ceil(-b)}` : `Recording… beat ${b.toFixed(1)}`); roll.draw(); },
    onChange: () => roll.resize(),
    onState: (on) => { $('rec').textContent = on ? '■ Stop recording' : '● Record'; $('rec').classList.toggle('primary', on); $('src').disabled = on; if (!on) { roll.playhead = null; roll.resize(); paintTracks(); msg('Recorded. Press Play to listen, or edit notes in the grid.'); } },
  });
  const stopRec = () => recorder.stop();
  $('rec').onclick = async () => {
    if (recorder.active) return stopRec(); if (player) stop();
    try { await recorder.start($('src').value); } catch (e) { msg('Recording error: ' + e.message + ($('src').value === 'mic' ? ' (the mic needs https:// or localhost)' : '')); }
  };

  // PC keys + MIDI guitar: always audition on the selected track's instrument; while recording they are captured
  const kHolds = new Map();
  const kDown = (m, info) => { const s = info && typeof info === 'object' ? info.s : undefined, f = info && typeof info === 'object' ? info.f : undefined; roll.keyOn(m, s); kHolds.get(m)?.release(); kHolds.set(m, synth.hold(m, 0.85, cur().instrument)); recorder.mode === 'keys' && recorder.noteOn(m, s, f); };
  const kUp = (m) => { roll.keyOff(m); kHolds.get(m)?.release(); kHolds.delete(m); recorder.mode === 'keys' && recorder.noteOff(m); };
  const unKeys = bindKeyboardPanel(view.querySelector('.kbpanel'), { onDown: kDown, onUp: kUp }, { tuning: () => tuningMidi(p.tuning) });
  const unMidi = bindMidi({ onDown: kDown, onUp: kUp }, (names) => { view.querySelector('.kb-midi').textContent = names === null ? 'MIDI: not supported in this browser' : names.length ? 'MIDI: ' + names.join(', ') : ''; });

  // save / export
  const save = () => { if (!p.id) p.id = `proj-${Date.now().toString(36)}`; p.title = $('title').value.trim() || 'Untitled'; store.saveProject(structuredClone(p)); msg('Project saved on this device'); };
  $('save').onclick = save;
  const exporter = (label, fn) => async () => {
    if (!total()) return msg('Nothing to export yet'); msg(`${label}: rendering…`);
    try { const buf = synth.engine ? await captureProject(p, synth, (s) => msg(`${label}: recording in real time… ${s}s left`)) : await renderProject(p); const base = (p.title || 'composition').replace(/[^\w-]+/g, '_'); await fn(buf, base); msg(`${label} exported`); } catch (e) { msg(`${label} failed: ${e.message}`); }
  };
  $('mp3').onclick = exporter('MP3', async (buf, base) => download(await encodeMp3(buf), `${base}.mp3`));
  $('wav').onclick = exporter('WAV', async (buf, base) => download(encodeWav(buf), `${base}.wav`));
  $('mid').onclick = () => { if (!total()) return msg('Nothing to export yet'); download(encodeMidi(p), `${(p.title || 'composition').replace(/[^\w-]+/g, '_')}.mid`); };

  $('lesson').onclick = () => {
    const l = blankLesson(); l.title = p.title; l.bpm = p.bpm; l.timeSig = p.timeSig; l.creator = 'Me'; l.tuning = p.tuning || DEFAULT_TUNING; l.source = 'Composed in Gitarista';
    for (const tr of l.tracks) {
      const seen = new Set();
      tr.notes = p.tracks.filter((t) => t.part === tr.part).flatMap((t) => t.notes).filter((n) => { const k = `${n.t}|${n.midi}`; if (seen.has(k)) return false; seen.add(k); return true; }).map((n) => ({ ...n }));
    }
    if (!l.tracks.some((t) => t.notes.length)) return msg('No notes in tracks marked Lead / Rhythm');
    const f = finalizeLesson({ ...l, id: `my-${Date.now().toString(36)}`, addedAt: new Date().toISOString() });
    store.saveSheet(f); location.hash = `#/edit/${f.id}`;
  };

  return () => { stop(); stopRec(); clearInterval(refresh); roll.destroy(); unKeys(); unMidi(); kHolds.forEach((h) => h.release()); };
}
