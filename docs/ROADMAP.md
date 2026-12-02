# Pending upgrades

Ideas the user wants later. Not scheduled yet. Remove an entry once it ships.

- **Notes fade out quickly while playing.** On the review page, a note mark shown on the video during playback
  disappears about one second after its frame has passed, instead of staying on screen for a long time. Paused, the
  marks show as now. (Asked 2026-11-30.)
- **Bug: small picture after a mid-render switch to screenshots.** On 2026-12-01 a 2-worker render whose frames had
  see-through edge pixels left the raw path ("transparent pixels in frame 0") and produced the picture at about 22 % size
  in the top-left of a black 1080x1920 frame. Not reproduced with one worker on a scratch copy; the kit no longer makes
  see-through edges, so films avoid that path. Reproduce with 2 workers under load, then fix in render.js.

## Shipped
- 2026-11-29, review page:
  - a "Save all" button for unsaved drafts;
  - fullscreen video (`F`; `Shift+F` for the whole editor);
  - note marks can be dragged aside, which only moves them on this screen;
  - `Delete`/`Backspace` deletes the selected note, and `Ctrl+Z` within 6 s restores it;
  - approved notes are grey and hidden during playback.
