# Developer guidelines (the "why")

## Core architecture
- **Vanilla ES modules, no build step.** One `/public` serves the website, itch.io zip, Electron and Capacitor unchanged; nothing to rebuild per target but `js/config.js`.
- **Notes are beats, not seconds.** Speed and tempo are just a multiplier on beats-per-second, so wait and follow share one clock.
- **Shared lesson module.** `public/js/shared/lesson.js` and `fretboard.js` are pure and imported by both the browser and `routes/community.js`, so client and server validate identically. Never trust the client copy; the server always re-validates and re-finalizes.
- **Sheets carry a mandatory `license`.** `rebuildIndex` drops any sheet without one; `harvest:check` enforces >=100 sheets.
- **Local-first progress** (`ui/store.js`); server sync merges on top (max-merge). localStorage keys are `gitarista-*`.
- **Community sheets are files**, not DB rows, in `public/sheets/community/`, so the static index and offline clients treat them like any other sheet.
- **Service worker is network-first**, so developers and users never run stale JS while online; offline falls back to the last cached copy. SoundFonts and /api are excluded.
- **Never chain commit after an unchecked patch.** `test/syntax.test.js` parses every JS file so a broken browser module (no build step) fails `npm test` before it can be pushed.

## Guitar model decisions
- **`midi` is the source of truth; string/fret is an optional position.** The mic, the synth, MIDI export and imports all speak pitch. A note's `s` (string 1..6, 1 = thinnest) and `f` (fret) are stored only when someone chose a position; otherwise `assignPositions()` picks one. Pitch alone is ambiguous on guitar (the same pitch lives on up to 5 string/fret pairs), so a stored position that does not actually sound `midi` in the lesson's tuning is ignored (`hasPosition`), never trusted.
- **Tuning belongs to the lesson, not the user profile.** Drop D or DADGAD changes which fret a pitch lands on, so a sheet declares `tuning` and the fretboard, the mic's expected notes, the synth and the editor all derive positions from it. Changing the tuning in the player re-assigns positions from `midi`; it never changes pitches.
- **String numbering follows tab usage:** 1 = high e, 6 = low E; tuning arrays are low to high. Everywhere in the UI the lanes run low E (left) to high e (right) so the stage reads like looking down at the neck, while the TAB roll and printed TAB run high e at the top like real tab. Do not "unify" these: each matches what guitarists expect in that view.
- **Fingering is a heuristic.** `assignPositions` prefers low positions and keeps a chord within a 4-fret span on distinct strings, then labels the fretting finger 1-4 (0 = open). It is a learning aid; an explicit `s`/`f` on a note always wins, which is the hook for hand-authored tab.
- **Parts: lead and rhythm.** `lead` is the melody or solo line, `rhythm` is chords, bass and accompaniment. Import splits tracks by role/pitch (highest-register line = lead); hymns put the melody in lead and the other voices in rhythm. "Backing" only has something to play when you practise one part.
- **Computer-keyboard input maps a fret grid.** Six columns are the strings (left to right = strings 6..1) and four rows are four consecutive frets from a movable hand position p (`[` `]`, 0..20). It mirrors a left-hand position, so chord shapes are typed as shapes. Keys are mapped by physical `event.code` (works on any keyboard language) and typing in form fields is ignored.
- **Written pitch is an octave above sounding pitch.** Guitar is a transposing instrument: the engraver writes notes an octave higher on a treble clef with a small 8 below (G8 clef) and draws a 6-line TAB staff under it with the fret numbers. Everything else in the app (mic, synth, lesson times) uses sounding pitch.
- **Guitar range 40-88, validation range 36-92.** Standard tuning spans E2 (40) to the 24th fret of the high e (88). The wider 36-92 validation range admits low tunings (drop C) and the highest open tunings so a shared sheet in an alternate tuning is not rejected.
- **Plucked-string synthesis for the built-in guitars.** Nylon, steel and the electric voices use Karplus-Strong-style plucked strings (a short noise burst through a tuned, damped delay loop) because it sounds like a string with no samples to download, and it runs on a live or offline context so export matches playback. Real sounds come from the GeneralUser GS SoundFont (guitar programs 24 nylon, 25 steel, 26 jazz, 27 clean, 29 overdrive, 30 distortion).
- **Sheet sources are guitar-first.** The Mutopia Project's Guitar instrument category is harvested (public domain / CC licences, verified robots); Open Hymnal stays, with the melody as lead and other voices as rhythm, simplified to guitar range. Every sheet needs `license` + `source`.

## Microphone
- **Mic detection checks expected notes, it does not transcribe.** `public/js/mic/detect.js` looks at each candidate note's fundamental against the local median noise floor. This handles chords with no tracking state and is far more robust than polyphonic pitch tracking. Sensitivity trades `minDb`/`prominence`.
- **Confirm, do not discover.** The lesson already knows which notes it wants, so the detector gets that set (`expected`) and uses a lower threshold and ghost margin for them. Free detection stays strict so wrong notes are still caught.
- **Guitar needs different ghost handling than other instruments.** Low strings have strong 2nd and 3rd partials, and on E2-A2 the fundamental can be weaker than the partials (small speakers, phone mics). The ghost suppression and octave logic are tuned so an expected low note is confirmed from its harmonic series instead of being rejected as an octave ghost, while an unexpected strong partial is still not reported as a new note.
- **Tips shown to players come from physics:** tune first (detection compares against exact pitches), quiet room, device 20-50 cm from the soundhole or amp, or plug into an audio interface for electric guitar.
- **Echo avoidance.** Starting the mic turns the app's backing sound off; echoCancellation/noiseSuppression/AGC are disabled so the music signal is not mangled. Auto-mute from the mic is not persisted and shows a red badge, because a silently-saved mute looked like "sound not working" on the next visit.
- **Wait mode** pins the clock at the next required note and releases when every note in the group was heard since 400 ms before the wait began (so slightly early playing counts).
- **Why a second HTTPS port.** `getUserMedia` only works in secure contexts, and `http://192.168.x.x` is not one. `libs/https.js` makes a self-signed cert (SAN = localhost + current LAN IPs, regenerated when the IPs change) and `server.js` serves the same app on port+1 (3020 / 3021). Production sets `HTTPS=0`/`NODE_ENV=production` because the reverse proxy terminates TLS.
- **Wake lock** is released by the browser whenever the tab is hidden; `ui/wake.js` re-acquires on visibilitychange and on the first tap.

## Editor, engraving, audio
- **The TAB roll is the editor.** Six string lanes (thick low E at the bottom) match what guitarists read in tab. Typing digits retypes the selected note's fret and keeps its string; clicking a lane adds a note at the "fret" input. The step cursor gives step input from PC keys or MIDI.
- **Engraver scope and quantization.** `editor/engrave.js` quantizes to 16ths for display only (the lesson keeps exact times) so rests, beams and ties line up; notes crossing a barline are split and tied; beams group eighths and shorter within one beat. Not handled: several rhythmic voices on one staff, tuplets, slurs. If publishable scores are needed, adopt VexFlow instead of growing this.
- **Synth runs on live and offline contexts.** `Synth(ctx)` accepts an `OfflineAudioContext`, so MP3/WAV export renders the exact same instruments faster than real time, with no server. Scheduling is `scheduleTracks()` shared by preview and export. MP3 uses vendored lamejs (LGPL, `public/vendor/`), loaded lazily.
- **SoundFonts via vendored SpessaSynth (Apache-2.0)** bundled with esbuild into one ESM file (`public/vendor/spessasynth`; rebuild: `npx esbuild node_modules/spessasynth_lib/dist/index.js --bundle --format=esm --minify --outfile=public/vendor/spessasynth/spessasynth.bundle.js`). One shared Synth/AudioContext (`audio/shared.js`) so the chosen bank applies everywhere. Banks are downloaded by `scripts/fetch-soundfonts.js` (licenses and checksums in `soundfonts.config.json`), never hot-linked. Worklet synths are exported by real-time capture (`captureProject`) rather than OfflineAudioContext.
- **Recording quantizes at capture time** to the roll's snap. Mic gives note-on/off via the detector; MIDI gives exact on/off. Count-in is silent afterwards so the mic does not hear playback.
- **Touch input tracks pointer ids** so each finger owns its string/fret; `held` is ref-counted so two fingers on one cell do not release early.
- **Demo (Listen) is a Player flag**, not a separate engine: same clock and renderer, all notes autoplay, input and judging are ignored, results are not recorded.
- **Settings are live.** `Player.applySettings` re-derives which notes are required and re-opens notes of the newly required part that were already consumed as backing. Without this, switching part mid-song silently skipped the current notes.
- **"Hear only my guitar"** sets the synth master gain to 0 (everything the app makes); Listen temporarily un-mutes so the demo is audible.

## Import
- **Transcriber is a heuristic, not ML.** `shared/transcribe.js` reuses the live-mic detector on every FFT frame, with a frame-relative gate against spectral leakage, re-strike detection, minimum duration and window-position compensation. A polyphonic ML model (Basic Pitch) would beat it on dense mixes; swap in behind the same `transcribe()` signature. Vocal "removal" is only L-R center cancel.
- **Imports default to the "Personal use" license**, which the share validator rejects, so copyrighted material imported from files cannot be published by accident.
- **OMR runs on the server through Audiveris, not in the browser.** A hand-written JS version would give confidently wrong notes. We shell out to the optional Audiveris CLI (AGPL, Java), keep it out of the image, and reuse the MusicXML importer. The route sniffs magic bytes, writes to a random temp dir, uses execFile with an argv array (no shell), has a timeout and runs one job at a time.
- **Imported pitches get positions on import** (`assignPositions` in the lesson's tuning), so the stage and the TAB roll never show a note without a string/fret.

## Game and community
- **Scores are validated, not trusted.** `routes/scores.js` rejects unknown sheets, impossible totals and judged-note counts above the sheet's size. A determined cheater can still forge a plausible score because the game runs client-side.
- **Challenge scores use a server timing token.** The client asks POST /api/scores/start before a run; the server returns an HMAC token (user, sheet, start time). Submitting needs that token and the server rejects runs shorter than 0.6 x song length / speed. Tests set SCORE_MIN_RATIO=0 because they cannot wait a whole song.
- **Daily challenge is deterministic** (UTC day index), so every client agrees without a server call.
- **Moderation hides by moving files, not a database flag.** Three distinct reporters move the file to `public/sheets/_hidden` (folders starting with "_" are skipped by rebuildIndex); admins (ADMIN_USER_IDS) can restore or delete.

## Harvesting and content
- **Harvester adds one verified source at a time.** An adapter is only added after its robots.txt/license is checked. Rejected files are stored as `seen = -1` so the daily run never refetches them. Each run is capped (`HARVEST_MAX_PER_RUN`, default 400) and resumes next run.
- **Difficulty is a heuristic** (notes/sec, pitch range, chord density, fret span); `hymnLevel` scores rhythm density, parts and range with thresholds from the set's percentiles. Re-run `node scripts/harvest/reclassify.js` after tuning.
- **Open Hymnal adapter**: two cached static downloads (MIDI zip + ABC source), imports only tunes whose ABC line says `copyright: public domain`. `firstStanza()` keeps stanza 1. Modern worship songs are copyrighted, so none are included.
- **Hand-authored starter sheets are simplified** and original or public domain.

## Packaging
- **Electron uses a custom secure scheme** (`app://gitarista`) because `file://` cannot load ES modules or register service workers; the protocol handler rejects path traversal.
- **Capacitor 6 on purpose**: v7+ requires JDK 21, the project's toolchain is JDK 17.
- **Docker: don't bake installs.** Build-time `npm ci`/downloads made images huge and stale; the deploy owner runs `deploy/runtime-steps.txt` at start instead.
- **Generated assets are committed: no fresh harvest/download at deploy.** Harvested sheets and the harvest state go in git; SoundFonts use Git LFS when a bank exceeds GitHub's 100 MB file limit. `index.json` stays generated (it also lists community sheets that must never be committed).
- **Persistent containers need image-vs-volume thinking.** Named volumes only seed once, so runtime-added content goes to a separate `live` folder, dedupe is by file existence, and the index is served live because the harvester and web run in different containers. SoundFonts are checksummed because an image built without `git lfs pull` would seed a volume with ~130-byte pointer stubs.
- **Demo video = timed JPEG frames**, not Playwright's recordVideo. Frames carry real timestamps in an ffmpeg concat list. Overlays used for shots must be removed (`#shotOverlay`): the app is a single page, so a fixed-position node survives `goto('#/...')`.
