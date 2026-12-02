import { parseMidi, midiToLesson } from '../shared/midi.js';
import { musicXmlToLesson } from '../shared/musicxml.js';
import { transcribe, guessBpm, notesToLesson, toMono } from '../shared/transcribe.js';
import { mxlToXml } from '../shared/zip.js';
import { validateLesson } from '../shared/lesson.js';
import { store } from './store.js';
import { esc } from './library.js';
import { API_BASE } from '../config.js';
import { auth } from '../api.js';

const LICENSES = ['Personal use', 'Public Domain', 'CC0', 'CC-BY 4.0', 'CC-BY-SA 4.0'];

export async function renderImport(view) {
  view.innerHTML = `<div class="help" style="max-width:860px">
    <h1>Import</h1>
    <p class="muted">Turn a file or your own playing into a practice lesson. Notes outside the guitar range are moved by octaves, and strings and frets are chosen for you (MusicXML tab data is kept). Everything runs on your device. Imported lessons open in the editor so you can clean them up, then practice or share.</p>
    <div class="panel">
      <b>1 · Sheet or song file</b>
      <small class="muted">MIDI (.mid) · MusicXML (.musicxml / .xml / .mxl) · <b>sheet / tab PDF or photo/scan (png, jpg)</b> · Gitarista JSON · audio (mp3, wav, m4a…) or video (mp4, webm — its audio track)</small>
      <div class="row"><input id="file" type="file" accept=".mid,.midi,.musicxml,.xml,.mxl,.json,.pdf,image/png,image/jpeg,image/tiff,audio/*,video/*"></div>
      <div class="row"><label class="inl">Title <input id="title" placeholder="from file name"></label><label class="inl">Composer <input id="composer"></label>
        <label class="inl">License / source <select id="lic">${LICENSES.map((l) => `<option>${l}</option>`).join('')}</select></label></div>
      <small class="muted">Copyrighted songs: keep "Personal use" — the app will not let those be shared to the community.</small>
      <details><summary>Audio options</summary><div class="row" style="margin-top:8px">
        <label class="inl">Tempo (BPM) <input id="bpm" type="number" min="30" max="240" placeholder="auto" style="width:80px"></label>
        <label class="inl">Lowest note <select id="lo"><option value="40">E2 (standard low E)</option><option value="38">D2 (drop D)</option><option value="45">A2</option></select></label>
        <label class="inl">Sensitivity <input id="rel" type="range" min="25" max="55" value="38"></label>
        <label class="inl"><input id="cc" type="checkbox"> Reduce centered vocals</label></div>
        <small class="muted">Vocal reduction only cancels voices panned to the center (it also dulls a centered guitar) — real voice separation needs the optional server tool. Best results: a single clear solo guitar recording, one note at a time.</small></details>
    </div>
    <div class="panel" style="margin-top:12px"><b>2 · Record yourself</b>
      <small class="muted">Memorized a piece? Play it on your guitar near the microphone, stop, and it becomes a lesson.</small>
      <div class="row"><button id="rec">● Record</button><span id="timer" class="muted"></span><div class="level" style="flex:1;min-width:120px"><i id="lvl"></i></div></div></div>
    <div id="prog" class="level" style="margin-top:14px;display:none"><i></i></div><p id="status" class="muted"></p></div>`;
  const $ = (q) => view.querySelector('#' + q);
  const status = (t) => { $('status').textContent = t; };
  const progress = (p) => { $('prog').style.display = 'block'; $('prog').firstChild.style.width = `${Math.round(p * 100)}%`; };

  const finish = (lesson, fallbackTitle) => {
    lesson.title = $('title').value.trim() || lesson.title || fallbackTitle; if ($('composer').value.trim()) lesson.composer = $('composer').value.trim();
    lesson.license = lesson.license && lesson.license !== 'See source' ? lesson.license : $('lic').value; if ($('lic').value !== 'Personal use') lesson.license = $('lic').value;
    const err = validateLesson(lesson); if (err) return status('Could not import: ' + err);
    lesson.id = `my-${Date.now().toString(36)}`; lesson.addedAt = new Date().toISOString(); lesson.creator ||= 'Me';
    store.saveSheet(lesson); status(`Imported ${lesson.noteCount} notes. Opening the editor…`); setTimeout(() => { location.hash = `#/edit/${lesson.id}`; }, 500);
  };

  async function audioToLesson(arrayBuffer, name) {
    status('Decoding audio…'); progress(0.02);
    const ctx = new OfflineAudioContext(2, 1, 22050);
    let buf; try { buf = await ctx.decodeAudioData(arrayBuffer); } catch { return status('Could not decode that file. Try mp3, wav, m4a or mp4.'); }
    if (buf.duration > 600) return status('Please use a file under 10 minutes.');
    status('Listening for notes… (this can take a little while)');
    const notes = await transcribe(toMono(buf, $('cc').checked), buf.sampleRate, { lo: +$('lo').value, rel: +$('rel').value, onProgress: progress });
    if (notes.length < 4) return status('Hardly any notes were found. Try a louder, clearer recording or raise Sensitivity.');
    const bpm = +$('bpm').value || guessBpm(notes);
    finish(notesToLesson(notes, bpm, { title: name, source: 'Transcribed from audio (beta)' }), name);
  }

  // Sheet PDF / image -> optical music recognition on the server (Audiveris) -> MusicXML -> lesson
  async function sheetToLesson(f, base) {
    if (f.size > 20 * 1024 * 1024) return status('That file is over 20 MB. Use a smaller scan (150-300 dpi is enough).');
    status('Checking the recognition service…');
    const st = await fetch(API_BASE + '/api/omr/status').then((r) => r.json()).catch(() => null);
    if (!st?.available) return status('Sheet recognition is not available on this server yet. Export MIDI or MusicXML from your notation app, or ask the host to install Audiveris (see Help).');
    status('Reading the sheet music… this can take a minute or two. Keep this page open.'); progress(0.3);
    const r = await fetch(API_BASE + '/api/omr', { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...(auth.token ? { authorization: `Bearer ${auth.token}` } : {}) }, body: f });
    const j = await r.json().catch(() => ({})); if (!r.ok) return status(j.error || `Recognition failed (HTTP ${r.status})`);
    const l = musicXmlToLesson(j.musicxml, { title: base, license: $('lic').value, source: `Read from sheet image "${f.name}" (OMR, check for mistakes)` });
    progress(1); finish(l, base);
  }

  $('file').onchange = async () => {
    const f = $('file').files[0]; if (!f) return; const base = f.name.replace(/\.[^.]+$/, ''); const ext = (f.name.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'mid' || ext === 'midi') {
        const l = midiToLesson(parseMidi(new Uint8Array(await f.arrayBuffer())), { id: '', title: base, composer: '', genre: 'other', license: $('lic').value, source: `Imported MIDI "${f.name}"`, creator: '' });
        if (!l) return status('That MIDI has too few or too many notes to use.'); finish({ ...l, timeSig: [4, 4], tuning: 'standard' }, base);
      } else if (ext === 'musicxml' || ext === 'xml') {
        finish(musicXmlToLesson(await f.text(), { title: base, license: $('lic').value, source: `Imported MusicXML "${f.name}"` }), base);
      } else if (ext === 'mxl') {
        finish(musicXmlToLesson(await mxlToXml(await f.arrayBuffer()), { title: base, license: $('lic').value, source: `Imported MusicXML "${f.name}"` }), base);
      }
      else if (ext === 'json') { const j = JSON.parse(await f.text()); finish({ ...j, id: '' }, base); }
      else if (ext === 'pdf' || /^image\//.test(f.type)) await sheetToLesson(f, base);
      else await audioToLesson(await f.arrayBuffer(), base);
    } catch (e) { status('Import failed: ' + e.message); }
  };

  // record from the microphone, then transcribe
  let rec = null, stream = null, chunks = [], timerId = 0, an = null, actx = null, raf = 0;
  const stopRec = () => { if (rec && rec.state !== 'inactive') rec.stop(); clearInterval(timerId); cancelAnimationFrame(raf); };
  $('rec').onclick = async () => {
    if (rec && rec.state === 'recording') return stopRec();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { return status('Microphone unavailable. On a tablet/phone open the https:// address (see Help) and allow the mic.'); }
    chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data);
    actx = new AudioContext(); an = actx.createAnalyser(); actx.createMediaStreamSource(stream).connect(an); const td = new Float32Array(an.fftSize);
    const meter = () => { an.getFloatTimeDomainData(td); let s = 0; for (const v of td) s += v * v; $('lvl').style.width = Math.min(100, Math.sqrt(s / td.length) * 500) + '%'; raf = requestAnimationFrame(meter); }; meter();
    rec.onstop = async () => { stream.getTracks().forEach((t) => t.stop()); actx.close(); $('rec').textContent = '● Record'; $('timer').textContent = ''; await audioToLesson(await new Blob(chunks).arrayBuffer(), 'My recording'); };
    rec.start(); $('rec').textContent = '■ Stop & convert'; const t0 = Date.now();
    timerId = setInterval(() => { $('timer').textContent = `${Math.floor((Date.now() - t0) / 1000)} s`; }, 500);
  };
  return () => { stopRec(); stream?.getTracks().forEach((t) => t.stop()); };
}
