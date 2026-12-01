// Refresh a project's cached cover from the live player the user already opened.
// No hidden player, seeking or background refresh queue: the copy waits until the player has been paused and idle for
// a moment (reading a 1080p canvas back stalled playback for ~0.7 s, once after every code change).
export function createLiveCover({ source, save, visible = () => !document.hidden, idleMs = 2000 }) {
  let attemptedRevision = null, timer = null, stopped = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  return {
    update() {
      const revision = source.info.revision;
      if (stopped || !visible() || !revision || revision === attemptedRevision || source.seeking) return;
      // Skip the opening fade.
      if (source.displayedTime < Math.min(2, source.duration * 0.3)) return;
      cancel();
      if (source.paused === false) return;
      // every update while paused (a frame step) starts the wait again
      timer = setTimeout(async () => {
        timer = null;
        if (stopped || !visible() || source.info.revision !== revision || source.paused === false || source.seeking) return;
        attemptedRevision = revision;
        let picture;
        // snap() draws the shown moment again first, so a WebGL page's cleared buffer is not copied blank
        try { picture = source.snap ? source.snap(source.displayedTime, 480) : source.snapDisplayed(480); } catch { return; }
        if (!picture) return;
        try {
          const blob = await new Promise(ok => picture.toBlob(ok, 'image/jpeg', 0.82)); if (!blob) return;
          const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
          if (stopped || source.info.revision !== revision) return;
          await save({ data, revision });
        } catch { /* A cover failure must not interrupt playback or retry on every frame. */ }
      }, idleMs);
    },
    destroy() { stopped = true; cancel(); }
  };
}
