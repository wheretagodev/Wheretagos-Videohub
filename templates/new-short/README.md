# New short starter (9:16: TikTok, Reels, Shorts)

The vertical twin of `templates/new-film`: a 1080×1920 canvas at 30 fps with word-by-word captions. Copy this folder
to `<workspace>/films/<name>` and build the short in `film.js`. The project contract (`docs/PROJECT-CONTRACT.md` in the
VideoHub folder) applies as it does to a normal film.

| File | What it is |
|---|---|
| `index.html` | one 1080×1920 canvas `#c`, then `voice/words.js` and `film.js` |
| `film.js` | `renderOut(t)`, `READY`, `VH_SCENES`; `SAFE` (the area the phone app does not cover), `bigText()`, `captions(t)` |
| `voice/words.js` | `window.WORDS = [[start, end, "word"], …]`: the narration's timings (a placeholder until the voice exists) |
| `make-words.js` | `node make-words.js <timings.json> [offset]` writes `voice/words.js` from ElevenLabs (with-timestamps or speech-to-text), Whisper or plain word lists |
| `make-audio.js` | a placeholder `audio/mix.wav` (15 s) |
| `voice-tools.js` | `split` a take into lines, `cut` one line, `pitch` (deeper voice, same speed), `check` line files for silence, `words` (timings from the pauses, no paid transcription), `lines` (every captioned line has sound) |
| `render.js` | the template's chunked renderer, set to `VW = 1080`, `VH = 1920` |

Voice and captions:
1. Generate the voice once (e.g. ElevenLabs) and save it as `voice/voice.mp3`; save its timing JSON too (the
   with-timestamps response, or a speech-to-text transcript of the file).
2. `node make-words.js voice/timings.json` → captions follow the voice word by word.
3. Mix voice + music + effects into `audio/mix.wav` (VideoHub plays and renders that file).
4. `node voice-tools.js check voice/lines/*.mp3` after every voice rebuild, and `node voice-tools.js lines audio/voice.wav`
   (or `audio/mix.wav`) before calling it done. Renders of this 9:16 film are levelled to -14 LUFS unless
   `render.loudness` says otherwise (0 keeps the mix as it is).

Keep text and faces inside `SAFE`; press **W** in VideoHub's preview to see what the app covers. Then follow the normal
flow: `hub_project` (DUR 15, workers 2) → `hub_live` → the user's notes → render only when asked.
