# Pending upgrades

Ideas the user wants later. Not scheduled yet. Remove an entry once it ships.

_Nothing pending._

## Shipped
- 2026-12-10, redesign (docs/PLAN-2026-12-10-redesign.md):
  - Void violet palette and the pig2-void icon (Desktop shortcut: `ui/app.ico`);
  - icon-only sidebar with names on hover; slim review top bar with icon buttons;
  - timeline lanes start collapsed except scenes, notes and the sound; ⇕ opens or closes all;
  - a render progress bar along the top of every page, and the Render button fills up;
  - the agent at work: a cursor with the Claude mark goes to the note, scene or button it touches, plus a short
    feed (from hub events, no tokens); Settings switch "Agent activity".
- 2026-12-02 (plan docs/PLAN-2026-12-02.md):
  - `data/hub.log` records why the hub stopped; unhandled promise rejections no longer end it;
  - render.js: a chunk is retried only when it makes no new frame for 90 s (`STALL`), not after a fixed time;
  - `hub_snap`: up to 24 stills, `every: <seconds>`;
  - `templates/new-short/voice-tools.js` (split, cut, pitch, check, words, lines);
  - portrait films are levelled to -14 LUFS unless `render.loudness` says otherwise (0 = keep);
  - scenes may name their code file; notes then say which file to open;
  - measured: 4 render workers 40 % faster than 2; GPU canvas drawing not adopted (17 % faster, frames differ).
- 2026-12-02:
  - render dialog: "Also make a small copy for uploading" (`… small.mp4`, x264 CRF 23, about 35 MB per minute, beside
    the video in the outputs folder and the copy folder; `hub_render({small:true})`);
  - review page: while playing, a note shows from just before its frame to 1 s after it;
  - render.js: screenshot chunks re-apply the page size and refuse a canvas that does not fill the frame (the
    2026-12-01 render whose picture came out at 22 % in a black frame; not reproduced, guarded).
- 2026-11-29, review page:
  - a "Save all" button for unsaved drafts;
  - fullscreen video (`F`; `Shift+F` for the whole editor);
  - note marks can be dragged aside, which only moves them on this screen;
  - `Delete`/`Backspace` deletes the selected note, and `Ctrl+Z` within 6 s restores it;
  - approved notes are grey and hidden during playback.
