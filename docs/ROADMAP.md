# Pending upgrades

Ideas the user wants later. Not scheduled yet. Remove an entry once it ships.

_Nothing pending._

## Shipped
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
