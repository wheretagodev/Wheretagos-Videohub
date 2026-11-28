// A new vertical short (TikTok / Reels / Shorts), 1080x1920, written as code. See docs/PROJECT-CONTRACT.md (VideoHub folder).
//
//   window.renderOut(t)  draws second t synchronously on the fixed-size canvas (#c, 1080x1920)
//   window.READY = true  once every asset is loaded
//   window.VH_SCENES     the scenes [{name, t0, t1}] for VideoHub's timeline
//   window.WORDS         narration word timings from voice/words.js → word-by-word captions
//
// Golden rule: the picture is a pure function of t (no Date.now(), no state between frames, no unseeded Math.random()).
// Safe zones (press W in VideoHub's preview): the phone app covers the top ~160 px, the bottom ~480 px and a ~135 px
// column on the right. Keep text and faces inside SAFE.
(function () {
  'use strict';
  const W = 1080, H = 1920;
  const DUR = 15;                      // keep in step with render.env.DUR (hub_project) and the length of audio/mix.wav
  const SAFE = { x0: 60, x1: W - 140, y0: 170, y1: H - 490 };
  const cv = document.getElementById('c'), g = cv.getContext('2d');
  const FONT = '"Segoe UI", system-ui, sans-serif';

  const SCENES = [
    { name: 'Hook', t0: 0, t1: 2 },
    { name: 'Body', t0: 2, t1: 12 },
    { name: 'Payoff', t0: 12, t1: DUR },
  ];
  window.VH_SCENES = SCENES;

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = x => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const back = x => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  // pop-in scale for something appearing at t0 (overshoots a little)
  const pop = (t, t0, d = 0.3) => (t < t0 ? 0 : back((t - t0) / d));

  // Big outlined text, centred at (x, y); `lines` is a string or an array of lines.
  function bigText(lines, x, y, size, color = '#fff', scale = 1) {
    if (scale <= 0) return;
    lines = [].concat(lines);
    g.save(); g.translate(x, y); g.scale(scale, scale);
    g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = '#000';
    lines.forEach((ln, i) => { const yy = (i - (lines.length - 1) / 2) * size * 1.15; g.strokeText(ln, 0, yy); g.fillStyle = color; g.fillText(ln, 0, yy); });
    g.restore();
  }

  // Word-by-word captions from window.WORDS: groups of up to `per` words (a group also ends at . ! ? or a 0.35 s pause);
  // the word being spoken is highlighted and pops in. Drawn on the canvas (not HTML), inside the safe zone.
  const WORDS = (window.WORDS || []).map(([s, e, w]) => ({ s: +s, e: +e, w: String(w) }));
  function groupWords(words, per = 3) {
    const out = []; let cur = [];
    words.forEach((w, i) => {
      cur.push(w);
      const next = words[i + 1];
      if (cur.length >= per || /[.!?…]$/.test(w.w) || !next || next.s - w.e > 0.35) { out.push(cur); cur = []; }
    });
    return out;
  }
  const GROUPS = groupWords(WORDS);
  function captions(t, y = SAFE.y1 - 120, size = 92) {
    // the newest group that has started; it stays up 0.25 s after its last word unless the next group starts first
    const grp = GROUPS.filter(gr => t >= gr[0].s - 0.05).pop();
    if (!grp || t >= grp[grp.length - 1].e + 0.25) return;
    g.save(); g.font = `900 ${size}px ${FONT}`; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = '#000';
    const text = grp.map(w => w.w.toUpperCase()), gap = size * 0.3;
    const widths = text.map(s => g.measureText(s).width);
    let total = widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
    const k = Math.min(1, (SAFE.x1 - SAFE.x0) / total);   // shrink a group that would not fit
    let x = (SAFE.x0 + SAFE.x1) / 2 - total * k / 2;
    grp.forEach((w, i) => {
      const on = t >= w.s && t < w.e + 0.05, s = on ? 1 + 0.12 * (1 - clamp((t - w.s) / 0.15)) : 1;
      const cx = x + widths[i] * k / 2;
      g.save(); g.translate(cx, y); g.scale(k * s, k * s); g.textAlign = 'center';
      g.strokeText(text[i], 0, 0); g.fillStyle = on ? '#ffd23f' : '#fff'; g.fillText(text[i], 0, 0);
      g.restore();
      x += (widths[i] + gap) * k;
    });
    g.restore();
  }

  function background(t) {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1b1f3a'); gr.addColorStop(1, '#3a1b2f');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  function hook(t) { bigText(['YOUR HOOK', 'GOES HERE'], W / 2, 640, 120, '#fff', pop(t, 0.1)); }
  function body(t) { bigText('The middle', W / 2, 700, 100, '#fff', pop(t, 2)); }
  function payoff(t) { bigText('The payoff', W / 2, 700, 110, '#ffd23f', pop(t, 12)); }

  window.renderOut = function (t) {
    t = clamp(+t || 0, 0, DUR);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    background(t);
    if (t < 2) hook(t); else if (t < 12) body(t); else payoff(t);
    captions(t);
  };

  (async () => {
    await document.fonts.ready;
    window.renderOut(0);
    window.READY = true;
  })();
})();
