# Developer guide

See also [HANDOFF.md](HANDOFF.md) for the project overview, status and backlog.

## Run
```powershell
npm install
npm run build:sheets      # compile the starter sheets (also done on server start)
npm run harvest           # one harvest run (Mutopia Guitar category + Open Hymnal), or leave it to the daily worker
npm run soundfonts        # GeneralUser GS SoundFont into public/soundfonts
npm start                 # http://localhost:3020 and https://<pc-ip>:3021 (self-signed, for tablet/phone mic)
npm test                  # unit + API + syntax tests
```

## Layout
`server.js` (tiny) → `libs/app.js` → `routes/*` → `functions/*`. Frontend is vanilla ES modules in `public/js` (no build step):
`engine/` (player clock, stage renderer), `audio/` (synth, SoundFonts, export, computer-keyboard/MIDI input), `mic/` (detector + mic), `editor/` (TAB roll, engraver), `shared/` (pure code shared with the server: fretboard model, lesson validation, MIDI/MusicXML import, transcriber), `ui/` (screens).

## Guitar model (`public/js/shared/fretboard.js`)
- Strings are numbered like tab: **string 1 = thinnest (high e), string 6 = thickest (low E)**. A tuning is an array of 6 MIDI numbers low to high (index 0 = string 6). Ids: `standard`, `dropD`, `halfDown`, `dadgad`, `openG`, `openD`.
- `midiAt(s, f, tuning)`, `positionsFor(midi, tuning)` (all playable string/fret pairs, lowest fret first), `assignPositions(events, tuning)` (chooses `s`, `f` and the fretting finger 0-4 for a sequence, keeping chords on distinct strings within a 4-fret span), `noteName`, `noteNameOct`, `stringNames`, `CHORD_SHAPES` / `chordMidis`. Limits: `STRINGS` 6, `MAX_FRET` 24, `MIN_MIDI` 36, `MAX_MIDI` 92.
- Lesson note: `{t, d, midi, s?, f?, lyric?}` in **beats**; `midi` is the source of truth for mic and synth, `s`/`f` are an optional chosen position. Lesson: `{id,title,composer,genre,level,bpm,key,timeSig,tuning,parts:['lead','rhythm'],tracks:[{part,role,notes}],license,source,creator,minMidi,maxMidi,duration,noteCount}`.
- Player settings: `parts: 'both'|'lead'|'rhythm'`, `player.tuning`; each event carries `part`, `s`, `f`, `finger`.

## Input
`audio/pckeys.js`: 6 columns = 6 strings (left to right = strings 6..1), 4 rows = 4 consecutive frets (Z-row = p, A-row = p+1, Q-row = p+2, 1-row = p+3); `[` `]` move the hand position p (0..20). Web MIDI is hot-plug aware. All sources (touch, PC keys, MIDI, mic) feed the same callbacks.

## Targets
| Target | Command | Output |
|---|---|---|
| Website (gitarista.ohmcodes.com) | `docker compose up -d` behind Caddy/nginx (`deploy/`) | serves `/public` + API |
| itch.io HTML5 | `npm run build:itch` | `dist/itch/gitarista-itch.zip` (client bundle, API at the domain) |
| Windows | `npm run build:electron` | `dist/electron/Gitarista-<ver>-portable.exe` |
| Android | `npm run build:apk` | `dist/android/gitarista-debug.apk` |

All client targets use `scripts/build-all.js`, which copies `/public` to `dist/app` and rewrites `js/config.js` (`API_BASE` = `https://gitarista.ohmcodes.com`, override with `--api <url>`). SoundFonts and community sheets are fetched from the server at runtime.

**Android prerequisites:** JDK 17 (`JAVA_HOME` or `C:\Java\jdk-17*`), Android SDK (`ANDROID_HOME` or `%LOCALAPPDATA%\Android\Sdk`). Capacitor is pinned to v6 because v7+ needs JDK 21. App id `com.ohmcodes.gitarista`. Gradle downloads missing SDK platforms on first build. The script adds `RECORD_AUDIO` so the WebView can use the microphone.

**Electron** serves the bundle from a secure custom scheme `app://gitarista` (ES modules, service worker and `getUserMedia` need a secure context; `file://` does not work). Only media/MIDI/fullscreen permissions are granted. The exe is unsigned (no certificate): Windows SmartScreen will warn until it is signed.

**itch.io:** upload the zip as an HTML project, set the viewport (e.g. 1280×800) and enable fullscreen. Microphone inside the itch iframe depends on itch granting `microphone` to the embed; if it is blocked, players can use the on-screen/PC/MIDI input, or open the website. Sign-in with Google is not available inside itch (OAuth redirect); guest progress is local.

## Media (token-saving: one command)
`npm run media` starts the app in-process and drives it with Playwright (installed Edge/Chrome, no browser download). It writes `media-out/screens/*.png`, `media-out/video/gitarista-demo.{mp4,gif}` (timed frames encoded by ffmpeg-static), `itch/{cover-630x500,banner-1920x480,social-1280x640,icon-512}.png` + `itch/DESCRIPTION.md` (page text, tags, butler commands; features and changelog come from FEATURES.md / CHANGELOG.md), copies the gallery to `docs/media` and rewrites the marked blocks in README.md. Run it after features change; `--only screens,video,itch,readme` or `--no-video` for partial runs.

## Committed assets (no fresh harvest needed)
Harvested sheets, SoundFonts (Git LFS) and `data/harvest-state.json` are committed. After `npm run harvest` or `npm run soundfonts` **commit the results** (`public/sheets/harvested`, `data/harvest-state.json`, `public/soundfonts`). Fresh clones need `git lfs install && git lfs pull`.

## Persistent containers (named volumes)
`docker-compose.yaml` mounts four persistent volumes: `data` (sqlite db `gitarista.db` + harvester state), `community` (user-published sheets), `live` (sheets the harvester adds after deploy, via `HARVEST_OUT`) and `soundfonts`. A named volume is **seeded from the image only the first time it is created**; later image updates do not overwrite it. So: committed sheets stay in the image (updates reach you), anything added at runtime lives in `live`, and the harvester skips files that already exist in the image or the volume. The web container serves `/sheets/index.json` live.

### After the first deploy: dropping Git LFS
1. Verify on the server: `docker compose exec web node scripts/check-assets.js` — every bank must say `ok` (a **POINTER** line means the volume was seeded with LFS stubs; fix with `docker compose exec web node scripts/fetch-soundfonts.js` after deleting the stubs).
2. In the repo: `git rm --cached public/soundfonts/*.sf2`, `git lfs untrack "public/soundfonts/*.sf2"`, add `public/soundfonts/*.sf2` to `.gitignore` (keep `manifest.json` tracked), commit and push.
3. A brand-new server then runs `node scripts/fetch-soundfonts.js` once (checksummed) instead of pulling LFS.

## Docker: nothing is baked in
> The image **ENTRYPOINT** is `deploy/run-steps.sh`: it runs `deploy/runtime-steps.txt` (`npm ci --omit=dev` unless node_modules is current, asset check) and then execs the container command, for BOTH the web and harvester containers. A container started with a different entrypoint and no `npm ci` fails with `Cannot find package 'dotenv'`.

The image (`Dockerfile`) only holds Node + the source. Run `deploy/runtime-steps.txt` from your own startup script when the container starts: only `npm ci --omit=dev` is required (plus `git lfs pull` on the checkout), then `node server.js`; the optional harvester service runs `node scripts/harvest/worker.js`. Runtime needs only `dependencies` (adm-zip is one: the Open Hymnal adapter reads its zip).

## Server config
See `.env.example`. Production: `NODE_ENV=production`, `HTTPS=0`, `TRUST_PROXY=1`, `PUBLIC_URL=https://gitarista.ohmcodes.com`. CORS allows itch.io, `app://`, `https://localhost` (Capacitor) and `PUBLIC_URL`.

## Delegation (see CLAUDE.md)
Haiku: scans/docs/harvest batches. Sonnet: code + tests. Opus: only on request.

## Play Store release (Android)
1. `npm run keystore` once (creates secrets/gitarista-release.jks, gitignored; back it up and keep the passwords, Play needs the same key forever).
2. Set the printed ANDROID_KEYSTORE / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD env vars.
3. Bump `version` in package.json (versionCode = major*10000 + minor*100 + patch), then `npm run build:apk -- --release` -> dist/android/gitarista-release.aab (upload) and a signed .apk.

Server env: ADMIN_USER_IDS (comma list of user ids that see the moderation queue), REPORT_HIDE_AT (default 3), SCORE_SECRET (stable run-token key across restarts), SCORE_MIN_RATIO (default 0.6).
