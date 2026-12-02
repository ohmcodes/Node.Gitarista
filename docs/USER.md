# Gitarista — user guide

See the in-app **Help** page for the always-current version. Quick tour:

1. **Library**: pick a sheet (search, genre, level). Rate it with the stars.
2. **Play**: notes fall down six string lanes (low E on the left, high e on the right) onto the fretboard. The number on a note is the fret to press (0 = open string). *Wait for me* pauses until you play the right notes; *Play along* keeps going and scores Perfect / Good / Bad / Missed. Turn on the **microphone** to play your real guitar, or use the on-screen fretboard (multi-touch), your **computer keyboard** (see below) or a **MIDI guitar / controller**.
3. **Part / Backing**: practise **Lead** (melody or solo) or **Rhythm** (chords and bass) while the other part plays itself; add a metronome; **Hear only my guitar** silences the app; **Listen** plays the whole piece; **Loop A/B** repeats a hard bar.
4. **Create**: draw notes on the TAB roll (or type them with the keyboard: *Step input*), add lyrics, pick a tuning, print/save a treble + TAB PDF, share to the community.
5. **Compose**: several tracks with different instruments, record yourself, export MP3 / WAV / MIDI.
6. **Import**: MIDI, MusicXML, audio/video, or record yourself playing a memorized piece.
7. **Game**: daily challenge and leaderboards.
8. **Sound**: choose the built-in guitar (nylon, steel, clean, overdrive...), a GeneralUser GS SoundFont or add your own `.sf2`.

## Tunings
Pick the tuning in the player panel (Standard, Drop D, Half step down, DADGAD, Open G, Open D). Tune your real guitar to match before using the microphone. Sheets remember their own tuning.

## Microphone tips for guitar
- Tune up first. The app compares your sound with exact pitches, so a flat string can read as a wrong note.
- Use a quiet room and turn off **Backing sound** so the app does not hear itself.
- Phone or tablet about 20-50 cm from the soundhole or amp. For an electric guitar, plug into an audio interface (or USB adapter) and choose it in the device list.
- Low strings are the hardest to read: raise **Sensitivity** if low notes are missed, lower it if random notes trigger.
- Chords: play all strings of the chord together and let them ring.

## Computer keyboard as a fretboard
Six columns are the six strings, left to right = low E, A, D, G, B, high e. Four rows are four consecutive frets:
`Z X C V B N` = fret p, `A S D F G H` = p+1, `Q W E R T Y` = p+2, `1 2 3 4 5 6` = p+3.
`[` and `]` move the hand position p down or up one fret (0 to 20); at p = 0 the Z row plays the open strings.

## Fingering numbers
In the player panel set **Fingers -> Show 1-4**. Each falling note and the fretboard show 1 (index) to 4 (pinky), 0 for an open string. The numbers are suggestions computed by the app.

## Import a sheet PDF or photo
Import -> choose a PDF/PNG/JPG of a score. The server reads it into notes (takes 1-2 minutes). Check the result in the editor: recognition makes mistakes on blurry, skewed or handwritten scores. Needs the server to have sheet recognition installed. Imported notes get string/fret positions automatically; fix them in the TAB roll if you prefer another position.

## Profile, reporting and deleting sheets
Open Profile from the account button: see your stats, change your display name and delete sheets you shared. On someone else's community sheet use Report; three reports hide it until an admin reviews it. Challenge scores only count when you play a whole run with a stable connection.

## Compressed MusicXML
Import also accepts .mxl files exported by MuseScore, Finale and Audiveris.
