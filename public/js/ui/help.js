export function renderHelp(view) {
  view.innerHTML = `<div class="help" style="max-width:780px">
  <h1>Help &amp; how-to</h1>
  <h2>Play a lesson</h2><ul>
    <li>Pick a sheet in the <b>Library</b>. Notes fall down six string lanes (low E on the left, high e on the right). The number on a note is the fret to press, 0 = open string. Play it when it reaches the fretboard line.</li>
    <li><b>Wait mode</b>: the song pauses until you play the right note(s). <b>Play along</b>: it keeps going and grades your timing as Perfect / Good / Bad / Missed.</li>
    <li>Tap <b>Start</b>, then <b>Enable microphone</b> and play your real guitar near the device. No guitar handy? Tap the on-screen fretboard or use your computer keyboard.</li>
  </ul>
  <h2>Microphone</h2><ul>
    <li>Works with the tablet/phone mic, a PC mic, a USB-C mic or an audio interface (plug an electric guitar in and choose the interface in the device list).</li>
    <li><b>Tune up first</b> (the app compares against exact pitches) and use a quiet room. Hold the device about 20-50 cm from the soundhole or amp.</li>
    <li>Needs HTTPS (or localhost). If notes are missed, raise <b>Sensitivity</b> (low strings are the quietest to detect); if random notes trigger, lower it. Turn off <b>Backing sound</b> so the app does not hear itself.</li>
    <li>Chords: strum or pluck all notes of the chord together and let them ring.</li>
  </ul>
  <h2>Practice options</h2><ul>
    <li><b>Part</b>: both, lead only (the melody or solo line) or rhythm only (chords/bass). The other part plays itself as backing.</li>
    <li><b>Tuning</b>: Standard, Drop D, Half step down, DADGAD, Open G or Open D. Tune your guitar to match; the fretboard, microphone and sound follow it.</li>
    <li><b>Check</b>: <i>Pitch</i> needs the right notes; <i>Rhythm only</i> just needs you to play at the right moment.</li>
    <li><b>Fingers</b>: show 1-4 (index, middle, ring, pinky) on notes and the fretboard; 0 = open string.</li>
    <li>Speed, fret numbers / note letters / Do-Re-Mi / off, string colors and hit effects are all toggleable.</li>
  </ul>
  <h2>Microphone on a tablet / phone</h2><ul><li>Browsers only allow the mic on <b>https://</b> or localhost. Run <code>npm start</code> on your PC and open the <b>https://&lt;pc-ip&gt;:3021</b> address it prints on the tablet (accept the certificate warning once). Plain <code>http://ip:3020</code> cannot use the mic.</li></ul>
  <h2>Create your own sheets</h2><ul>
    <li><b>Create</b> opens a blank TAB roll (or edit any sheet - it forks a copy): six string lanes with the thick low E at the bottom, like tab. Click a lane to add a note, type digits to change the fret of the selected note, drag to move, drag the right edge to resize, right-click to delete. Blue = lead (melody/solo), orange = rhythm (chords/bass).</li>
    <li>Select a note to type a <b>lyric</b>. Lyrics show on the falling notes and in print.</li>
    <li><b>Print / PDF</b> makes an engraved treble staff (written an octave above the sounding pitch) with a TAB staff underneath; choose "Save as PDF" in the print dialog.</li>
    <li><b>Share to community</b> (sign in first) publishes it for everyone; pick a license and confirm you have the right to share it.</li></ul>
  <h2>Sounds (SoundFonts)</h2><ul><li>Pick <b>Sound</b> in the player, editor or composer: the built-in guitars (nylon, steel, clean, overdrive, acoustic bass, synth lead, pluck), the GeneralUser GS bank installed on the server (<code>npm run soundfonts</code>; guitar programs nylon, steel, jazz, clean, overdrive, distortion), or add your own <b>.sf2</b> file. VST plugins cannot run inside a web page, so SoundFonts are the way to change the sound.</li><li>The first load of a big bank takes a moment; it is cached afterwards. Credits and licenses show under the selector.</li></ul>
  <h2>Import</h2><ul><li><b>Import</b> accepts MIDI, MusicXML, audio and video. Audio is transcribed on your device (beta: best for one clear instrument) - always check and clean it in the editor. Imported notes get string/fret positions automatically. You can also <b>record yourself</b> playing a memorized piece and turn it into a lesson.</li><li><b>Sheet PDF or photo</b> (png/jpg): read by the server with optical music recognition when the host has it installed (about 1-2 minutes). Always check the result in the editor.</li></ul>
  <h2>Game &amp; leaderboards</h2><ul><li>Open <b>Game</b> for the daily challenge and quick picks, or press <b>Play as challenge</b> on any sheet. Challenges play along in real time; Perfect/Good/Bad/Missed, combos and speed set your score. Sign in to appear on the leaderboards.</li></ul>
  <h2>Listen &amp; mute</h2><ul><li><b>▶ Listen</b> plays the whole sheet by itself so you can hear it first.</li><li><b>Mute my sounds</b> stops the app from sounding the notes you play, so you only hear your real guitar (turned on automatically when the microphone starts).</li></ul>
  <h2>Compose &amp; export</h2><ul><li><b>Compose</b>: add tracks, pick an instrument per track, click the grid to add notes. <b>Record</b> captures your playing (mic or MIDI guitar) into the selected track. Export <b>MP3 / WAV / MIDI</b>, or <b>Make lesson</b> to practice and share it.</li></ul>
  <h2>Playing on a tablet screen</h2><ul><li>Tap several frets at once for chords, hold a note to let it ring, slide a finger across the strings. A USB / Bluetooth MIDI guitar or controller works too (Chrome/Edge).</li></ul>
  <h2>Christmas &amp; worship</h2><ul><li>Use the <b>🎄 Christmas</b>, <b>🙏 Worship hymns</b> and <b>✝ Easter</b> buttons in the Library. The hymns are public-domain settings simplified for guitar (melody = lead, other voices = rhythm), first verse only. Modern worship songs are copyrighted and cannot be included.</li></ul>
  <h2>Record yourself</h2><ul><li>In <b>Create</b> and <b>Compose</b> press <b>● Record</b> and choose <b>Real guitar (microphone)</b> or <b>PC keys / MIDI guitar</b>. After a 4-beat count-in your playing is written into the selected track.</li></ul>
  <h2>Computer keyboard &amp; MIDI</h2><ul><li><b>Computer keyboard</b>: the six columns are the six strings (left to right: low E, A, D, G, B, high e) and the four rows are four consecutive frets: <b>Z X C V B N</b> = fret p, <b>A S D F G H</b> = p+1, <b>Q W E R T Y</b> = p+2, <b>1 2 3 4 5 6</b> = p+3. <code>[</code> and <code>]</code> move the hand position p down/up one fret (0-20); at p = 0 the Z row plays the open strings. Works in the player, editor and composer.</li><li><b>MIDI guitar / controller</b>: plug in (USB or Bluetooth) and play — Chrome, Edge and Android Chrome support it. In <b>Create</b>, tick <b>Step input</b> to type notes with the computer keyboard or MIDI (Space = rest, Backspace = back).</li></ul>
  <h2>TAB roll view</h2><ul><li><b>Size</b> sets the lane height. Pan with the ✋ button, Space-drag or middle mouse; zoom with ctrl+wheel or pinch; <b>Fit</b> jumps to your notes.</li></ul>
  <h2>Full screen</h2><ul><li>Use the ⛶ button on the stage; ☰ hides or shows the settings panel.</li></ul>
  <h2>Progress &amp; ratings</h2><ul><li>Stars and best scores save on this device (guest). Click the stars on a sheet to rate it.</li></ul>
  <h2>Coming next</h2><p class="muted">Chord diagrams, bends/slides/hammer-ons, more free sheet sources. See FEATURES.md.</p>
  </div>`;
}
