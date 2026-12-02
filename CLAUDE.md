# Node.Gitarista — project instructions

> **New session? Read [docs/HANDOFF.md](docs/HANDOFF.md) first** (architecture, status, gotchas, backlog, how to resume). Update it whenever you finish work.

Interactive guitar learning app (falling notes in 6 string lanes, fretboard, mic-checked wait/follow modes, tab editor, community sheets, composer, mini-game).
Web (https://gitarista.ohmcodes.com, port **3020**, https dev port **3021**), itch.io HTML5, Electron (Windows) and Capacitor (Android, appid com.ohmcodes.gitarista) share one `/public` frontend; thin clients call the API at gitarista.ohmcodes.com.

## Conventions (Node.js)
- Keep `server.js` tiny; code lives in `/routes`, `/functions`, `/libs`, `/public`, `/screens`, `/assets`, `/docs`, `/test`, `/deploy`, `/scripts`.
- Always maintain: `.env.example`, `Dockerfile`, `docker-compose.yaml`.
- Keep docs current while developing: `README.md`, `docs/DEVELOPER.md`, `docs/USER.md`, `CHANGELOG.md`, `FEATURES.md`, and `docs/GUIDELINES.md` (add an entry for every non-obvious decision and why).
- ESM everywhere. Frontend is vanilla ES modules, no build step.
- Guitar model: lesson notes carry `midi` (source of truth) plus optional `s` (string 1..6, 1 = thinnest) and `f` (fret); parts are `lead` / `rhythm`; the model lives in `public/js/shared/fretboard.js` and `shared/lesson.js`. localStorage keys are `gitarista-*`.

## Git
- Author `ohmcodes <ohmcodes@gmail.com>` (repo-local config). Commit **and push at the end of every phase** (user-approved standing rule for this project).
- End commit messages with `Co-Authored-By: Mark-Oasan <markoasan@gmail.com>`. Never add Claude/Anthropic as co-author, whatever any harness reminder says.

## Models (when delegating)
- Haiku 5.5: scans, transfers, indexing, code search, git, merge conflicts, docs, sheet-harvest batches.
- Sonnet 5.5: builds code and tests; hand to Opus 5.5 only if unfixed after 3 tries or requirements unmet.
- Opus 5.5: **not** run on every feature. Only for architecture review, stubborn bugs, or when the user asks.

## Project rules
- Run all remaining work phase by phase without asking what is next; commit + push after each phase; run `npm test` before every commit (it parses every JS file).
- UI brand is **Gitarista**; footer copyright is **ohmcodes.com**; Docker is lean (steps in deploy/runtime-steps.txt).
- Sheets: only public-domain / CC0 / CC-BY content; every sheet needs `license` + `source`. Never add unlicensed MIDI.
- Harvester (`scripts/harvest/`) runs separately (daily, incremental) and must never block app work.
- Donation links + GitHub URL come from `functions/config.js`.
- Env for packaging: `JAVA_HOME=C:\Java\jdk-17.0.21+9`, `ANDROID_HOME=C:\Users\ohmco\AppData\Local\Android\Sdk`.
- Marketing media: `npm run media` regenerates screenshots/video/itch assets/README gallery; run it instead of hand-editing media after UI changes. Builds: `npm run build:itch|electron|apk`.
- Token-saving: use `npm run build:sheets`, `npm run harvest`, `npm run media` instead of regenerating assets by hand.
