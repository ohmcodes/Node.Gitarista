# Gitarista — project handoff (read this first in a new session)

Everything needed to continue the project without the original conversation. Keep this file current: **update the "Status", "Backlog" and "Change log of this doc" sections whenever you finish work.** Repo: https://github.com/ohmcodes/Node.Gitarista · Site: https://gitarista.ohmcodes.com · Port **3020** (https dev port 3021).

## 1. What it is
A Yousician / Rocksmith-style guitar learning app (brand **Gitarista**; repo name is Node.Gitarista). Notes fall down six string lanes (low E left, high e right) onto a fretboard strip; each note shows its fret number. The app listens through the microphone (tablet / PC / USB-C / audio interface) and either **waits** for the right notes or lets you **play along** with Perfect/Good/Bad/Missed scoring. Plus: tunings, lead/rhythm part selection, community sheets, a TAB-roll editor with treble + TAB print/PDF, multi-track composer with MP3 export, imports (MIDI/MusicXML/audio), a game with leaderboards, SoundFonts, and builds for web, itch.io, Windows (Electron) and Android (Capacitor).

**Provenance.** This is a new repo derived from the engine of a sibling learning app (same player clock, judging, mic architecture, server, harvester and build tooling). The domain model, stage, input, editor, engraver, instruments and content were converted to guitar in one port (see §5). History starts fresh at 0.1.0.

## 2. Owner preferences (from the user; also in CLAUDE.md and Claude memory)
- Node.js conventions: tiny `server.js`, modular folders, `.env.example`, Dockerfile, docker-compose, and always-current README / CHANGELOG / FEATURES / developer docs / user docs / `docs/GUIDELINES.md` (add an entry for every non-obvious decision).
- Git: author `ohmcodes <ohmcodes@gmail.com>` (repo-local config); commit message ends with `Co-Authored-By: Mark-Oasan <markoasan@gmail.com>`; **never** add Claude/Anthropic as co-author. **Commit and push at the end of every phase** (standing approval).
- Model use when delegating: Haiku = scans/docs/harvest batches, Sonnet = code + tests, **Opus not run on every feature** (only on request / stubborn bugs).
- Run phases back-to-back without asking "what next?". Stop only for real blockers (credentials, product decisions).
- Footer copyright reads **© <year> ohmcodes.com**; donation links (BuyMeACoffee, PayPal, Patreon) are in `functions/config.js` and `public/js/config.js`.
- Title/branding in the UI is just **Gitarista** (not "Node.Gitarista").
- The user tests on a tablet/Android/iPad via the web first; microphone needs HTTPS (see §6).
- Deployment: the Docker image is **lean — nothing baked in**; the owner's own startup script runs `deploy/runtime-steps.txt`.

## 3. Architecture
```
server.js                  tiny entry (http 3020 + self-signed https 3021 in dev)
libs/app.js                express app, CORS allow-list, static /public, rebuilds sheet index at start
libs/db.js                 node:sqlite (users, sessions, progress, ratings, comments, scores); data/gitarista.db
libs/https.js              self-signed LAN cert (SAN = localhost + LAN IPs) so tablets can use the mic
libs/rateLimit.js          in-memory limiter
routes/                    auth, social (progress/ratings/comments), scores (leaderboards), community (publish), index
functions/                 auth (Bearer sessions, Google/itch verify), notation (starter-sheet notation + rebuildIndex), config, harvestStatus, midi (re-export)
public/                    the whole frontend: vanilla ES modules, NO build step
  index.html, css/theme.css, sw.js (network-first), manifest.webmanifest, icons/, favicon.svg, auth-itch.html
  js/app.js                router (#/ , #/play/<id>, #/game[/<id>], #/edit[/<id>], #/compose[/<id>], #/import, #/help, #/profile), theme, footer, account
  js/engine/player.js      lesson clock + judging (wait / follow / demo(Listen) / A-B loop / metronome), settings applied live, tuning, per-event s/f/finger
  js/engine/stage.js       canvas: 6 string lanes, falling notes with fret labels, fretboard strip, 9 backgrounds, 8 hit effects, multi-touch
  js/audio/                synth.js (7 built-in guitar-family instruments, plucked-string synthesis), sf.js (SoundFont engine via vendored SpessaSynth), shared.js (ONE shared Synth),
                           export.js (offline render + MP3/WAV/MIDI), pckeys.js (fret-grid computer keyboard + Web MIDI), recorder.js (mic or keys recording)
  js/mic/                  detect.js (expected-note spectrum check tuned for guitar partials), mic.js (device picker, onsets/offs)
  js/editor/               roll.js (TAB roll: 6 string lanes, fret input, pan/zoom/pinch, step cursor), engrave.js (treble G8 + TAB staff SVG for print/PDF)
  js/shared/               fretboard.js (tunings, positions, fingering), lesson.js (validation/finalize, shared with the server), midi.js, musicxml.js, transcribe.js, zip.js
  js/ui/                   library, playerView, editor, compose, import, game, help, account, profile, soundPicker, store (localStorage gitarista-*), wake
  vendor/                  lame.min.js (MP3, LGPL), spessasynth/ (bundled worklet synth, Apache-2.0)
  sheets/                  starter/ (committed), harvested/ + community/ + index.json (generated; harvested committed)
scripts/                   build-sheets, sheets-src (starter guitar sheets), harvest/ (run, worker, check, reclassify, adapters/mutopia (Guitar category) + openhymnal),
                           fetch-soundfonts (+ soundfonts.config.json), check-assets, build-all (client bundle + itch zip), build-apk, make-icons, make-keystore, media/
electron/main.cjs          Windows shell (custom secure scheme app://gitarista)
deploy/                    Caddyfile, runtime-steps.txt, run-steps.sh
test/                      core, api, midi, import, hymns, fretboard, syntax (parses every JS file)
docs/                      DEVELOPER.md, USER.md, GUIDELINES.md (the "why"), HANDOFF.md (this), media/ (README gallery)
itch/                      cover/banner/social + DESCRIPTION.md (itch page text + butler commands)
```
Data model: **lesson JSON** `{id,title,composer,genre,level,bpm,key,timeSig,tuning,parts:['lead','rhythm'],tracks:[{part:'lead'|'rhythm',role,notes:[{t,d,midi,s?,f?,lyric?}]}],license,source,creator,minMidi,maxMidi,duration,noteCount}`; times are **beats** (quarter notes); `s` = string 1..6 (1 = thinnest), `f` = fret 0..24. Every sheet needs a `license` (index drops sheets without one). Tunings: standard, dropD, halfDown, dadgad, openG, openD.

## 4. Commands
```powershell
npm install ; npm start          # http://localhost:3020  https://<pc-ip>:3021
npm test                         # incl. syntax parse of every JS file — run before every commit
npm run harvest                  # import free sheets (Mutopia Guitar + Open Hymnal) — idempotent, resumable, daily via harvest:daemon
npm run soundfonts               # GeneralUser GS into public/soundfonts
npm run build:sheets | harvest:reclassify | icons
npm run build:itch | build:electron | build:apk   # dist/itch/*.zip, dist/electron/*.exe, dist/android/*.apk
npm run media                    # screenshots, demo mp4/gif, itch cover/banner/text, README gallery (Playwright + Edge, ffmpeg-static)
```
Env for packaging: `JAVA_HOME=C:\Java\jdk-17.0.21+9`, `ANDROID_HOME=C:\Users\ohmco\AppData\Local\Android\Sdk`. Capacitor is pinned to **v6** (v7+ needs JDK 21). ffmpeg is not installed system-wide (media uses `ffmpeg-static`).

## 5. Status
**What this repo is right now:** a freshly converted codebase (CHANGELOG 0.1.0). The engine (clock, judging, server, accounts, community, game, import/export, harvester, packaging) comes from a sibling project where it was exercised in a browser; the guitar-specific layers were rewritten in the port as specified in the porting brief:
- Fretboard model (`shared/fretboard.js`): 6 tunings, position finder, automatic string/fret + finger assignment, chord shapes; lesson model with `parts` lead/rhythm and `tuning`.
- Stage with 6 string lanes, fret labels and a fretboard strip; computer-keyboard fret grid; Web MIDI input; part selection; plucked-string instruments; GeneralUser GS guitar programs.
- TAB-roll editor, treble G8 + TAB engraving, composer recording, imports that assign positions.
- Guitar starter sheets, Mutopia Guitar-category and Open Hymnal adapters, brand/ports/domain/appid renamed.

**Verified:** whatever `npm test` covers (unit, API, syntax parse of every JS file, fretboard model tests). Treat everything else in the list above as implemented-per-brief but only as verified as the tests and any manual browser pass recorded in §9.

**NOT verified:**
- **A real guitar into a real microphone** (phone, tablet, PC mic, audio interface, MIDI guitar). Mic detection for guitar (ghost/octave handling for strong low-string partials, thresholds) was tuned against synthetic spectra only; expect to tune `minDb`, `prominence`, the ghost margin and `Mic.sens` on real hardware, especially E2-A2.
- Comfort of the fret-grid computer-keyboard layout and the fingering heuristic with real players.
- The Karplus-Strong instruments by ear, GeneralUser GS guitar patches in the browser, SoundFont download on a fresh server (`check:assets`).
- Engraved treble G8 + TAB output against a real score (print preview only).
- APK on a device/emulator, Windows exe launch, itch embed mic permission, Docker run, DNS/TLS on gitarista.ohmcodes.com, Google/itch sign-in (no client IDs), Play Store listing.
- Harvest from Mutopia's Guitar category and its difficulty/lead-rhythm heuristics on the full catalogue (run `npm run harvest` once and inspect the output before committing it).

## 6. Gotchas
- **Mic needs a secure context.** `http://192.168.x.x:3020` cannot use it → open `https://<pc-ip>:3021` (self-signed; accept once) or localhost. Production: HTTPS via the reverse proxy.
- **No build step ⇒ a syntax error ships.** `test/syntax.test.js` parses every JS file; always run `npm test` before committing.
- **Don't put `//` comments in the middle of one-line statements** when patching (it swallowed the rest of the line).
- Browser module cache: after editing JS, hard-reload; `?v=N` does not bust imported modules — reload the tab.
- The header theme button id is `themeBtn`; the player panel has its own `#mode` select (duplicate ids confused tests once).
- Windows/Git-bash: `pkill` doesn't exist (use PowerShell `Stop-Process` on the port); `gradlew.bat` must be run as `.\gradlew.bat`; Node 24 needs `node --test test/*.test.js` (not the dir).
- `node:sqlite` is built in (experimental warning); no native modules to compile. DB file is `data/gitarista.db`; IndexedDB for user SoundFonts is `gitarista-soundfonts`.
- Heredocs with quotes/backticks break in bash tool calls: write patch scripts to a file and run them.
- Electron needs `signAndEditExecutable:false` (no cert / symlink privileges); the exe is unsigned and has no embedded icon.
- Android: the `sdkmanager` wrapper launches an "Android CLI" with a terms prompt — don't use it; Gradle auto-downloads the needed SDK platform.
- **String numbering:** string 1 = thinnest (high e), 6 = low E; tuning arrays are low to high; the stage shows low E on the left, the TAB roll and printed TAB show high e on top. See GUIDELINES.
- A stored `s`/`f` that does not sound the note's `midi` in the lesson's tuning is ignored; always keep `midi` correct.
- **Committed on purpose** (no fresh harvest/download needed to deploy): `public/sheets/harvested/`, `public/soundfonts/*.sf2` (**Git LFS**; run `git lfs install` + `git lfs pull` on fresh clones/servers) + `soundfonts/manifest.json`, `data/harvest-state.json`. Gitignored: `public/sheets/index.json`, `public/sheets/community/`, `data/*` (db, certs, logs, caches), `dist/`, `android/`, `build/`, `media-out/`.
- **Container data is persistent:** see DEVELOPER.md "Persistent containers" for the volume model and the procedure to drop Git LFS after the first deploy.
- **LFS bandwidth:** GitHub free LFS is 1 GB storage + 1 GB/month; every clone/deploy that pulls LFS downloads the bank. If that becomes a problem, convert to compressed SF3 or host on a CDN and point the manifest at it.
- Cloudflare-protected sites cannot/should not be crawled; only adapters whose robots.txt/licence were verified are enabled (Mutopia, Open Hymnal).
- VST plugins cannot run in a browser → SoundFonts are the supported way to change the sound.
- **Deploy error "Cannot find package 'dotenv'"** = a container started without `npm ci --omit=dev`. The image ENTRYPOINT (`deploy/run-steps.sh`) does it for web and harvester; if you override it, run the install yourself.

## 6b. Is re-running the scripts the same as the committed data?
- **SoundFonts:** `soundfonts.config.json` records each bank's SHA-256 and `fetch-soundfonts.js` / `check-assets.js` report "identical" or "upstream changed" (GeneralUser GS is fetched from the author's repository, so it could change upstream).
- **Hymns (Open Hymnal):** deterministic for the pinned edition files (cached); if the site retires those file names the adapter fails until the names in `openhymnal.js` are updated.
- **Mutopia:** NOT identical over time — the catalogue grows, the first run is capped per adapter, and files carry an `addedAt` timestamp. Running `npm run harvest` on a committed tree is idempotent and only adds new pieces.
- Difficulty labels come from heuristics in code; `harvest:reclassify` relabels everything after a threshold change.

## 7. Backlog / ideas (not done)
- **Verify on real hardware first** (see §5 NOT verified): guitar through mic / audio interface, tune detection thresholds, APK, itch embed mic, Docker run, MIDI guitar.
- Chord-diagram library and chord-name labels in the player (`CHORD_SHAPES` / `chordMidis` exist in fretboard.js).
- Techniques: bends, slides, hammer-ons/pull-offs as note attributes (tab symbols, judging, synth).
- Harvest: run the Mutopia Guitar adapter, review the lead/rhythm split and levels; more sources only after robots + licence checks (OpenScore, Wikimedia Commons PD scores).
- Google/itch OAuth: needs `GOOGLE_CLIENT_ID` / `ITCH_CLIENT_ID` in `.env`; itch-in-iframe and Electron/Capacitor sign-in flows are not designed.
- Sheet PDF/image import needs Audiveris on the server (`AUDIVERIS_CMD`); not verified against a real run. Voice separation (Demucs) and an ML transcriber (Basic Pitch) are open.
- Engraver: no multi-voice per staff, tuplets, slurs, dynamics (or adopt VexFlow).
- Anti-cheat: full input replay; avatars.
- Sign Windows exe (code-signing cert). Play: build script exists (`npm run keystore`, `npm run build:apk -- --release`); you still need a Play Console account + listing. iOS via PWA only.

## 8. How to resume in a fresh session
1. `git pull` (+ `git lfs pull`), `npm install`, `npm test`, `npm start`.
2. Read `CLAUDE.md` (rules), this file, `docs/GUIDELINES.md` (decisions), `FEATURES.md` / `CHANGELOG.md`.
3. Pick from §7, implement, add tests, update docs (FEATURES, CHANGELOG, GUIDELINES, help page text in `public/js/ui/help.js`, this file), run `npm test`, run `npm run media` if the UI changed, commit + push.
4. For UI verification use the in-app browser against http://localhost:3020 (hard-reload after edits).

## 9. Change log of this doc
- 2026-12-01: created for the 0.1.0 initial release (new repo derived from a sibling project's engine; guitar layers implemented per the porting brief; hardware verification outstanding).
