// Line icons instead of emoji. The UI's strings keep their emoji (short, and tests read them); startIcons() swaps
// each emoji the page shows for the matching SVG, in every page, as it appears. Titles (tooltips) and <option> text
// cannot hold an SVG, so the emoji is dropped there. Canvas text is not touched (draw those without emoji).
// Paths: 24×24, stroke = currentColor, so an icon takes its button's colour.
const P = {
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  back: '<path d="M17 4.5v15L5 12z" fill="currentColor"/>',
  pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>',
  first: '<path d="M18 5v14L8 12z" fill="currentColor"/><path d="M6 5v14"/>',
  last: '<path d="M6 5v14l10-7z" fill="currentColor"/><path d="M18 5v14"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  folder: '<path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-9 8.5"/>',
  hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 5 9 6 9 8.5s-9 3.5-9 8.5M16.5 3.5c0 5-9 6-9 8.5s9 3.5 9 8.5"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
  layers: '<path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M2.5 12s3.5-6.5 9.5-6.5c2 0 3.7.7 5 1.7M21.5 12s-3.5 6.5-9.5 6.5c-2 0-3.7-.7-5-1.7"/><path d="M4 20L20 4"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  camera: '<path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h2.5L9 4.5h6l1.5 2H19A1.5 1.5 0 0 1 20.5 8v10A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"/><circle cx="12" cy="13" r="3.5"/>',
  video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5.5-3v9l-5.5-3z"/>',
  alert: '<path d="M12 4L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.5"/>',
  ruler: '<path d="M4 20L20 4l-3-1-14 14 1 3z"/><path d="M8 13l1.5 1.5M11 10l1.5 1.5M14 7l1.5 1.5"/>',
  slow: '<path d="M20 15.5H4a8 8 0 0 1 16 0z"/><path d="M12 15.5l3.5-4.5"/>',
  person: '<circle cx="12" cy="5.5" r="2.5"/><path d="M12 8v7M7 11h10M12 15l-3.5 6M12 15l3.5 6"/>',
  film: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 9l15-4.5.7 2.5L4.2 11.5M8 7.5l2 3M13 6l2 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  type: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  sliders: '<path d="M6 4v16M12 4v16M18 4v16"/><rect x="4" y="13" width="4" height="3" rx="1" fill="currentColor"/><rect x="10" y="7" width="4" height="3" rx="1" fill="currentColor"/><rect x="16" y="11" width="4" height="3" rx="1" fill="currentColor"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  box: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
  note: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9 12h7M9 15.5h7"/>',
  chat: '<path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  scissors: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.5 8l11 9M8.5 16l11-9"/>',
  strip: '<rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="M8 3.5v17M16 3.5v17M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4"/>',
  library: '<path d="M4.5 4.5h3.5v15H4.5zM10 4.5h3.5v15H10zM15.5 5.5l3.3-.9 3.2 14.5-3.4.9z"/>',
  maximize: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.5"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.8-2.5 2-2.5 4M12 16.5v.5"/>',
  file: '<path d="M6 3.5h8.5l4 4v13H6z"/><path d="M14.5 3.5v4h4"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h2.4a3.5 3.5 0 0 0 3.5-3.5c0-4.2-3.8-7.5-8.5-7.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/>',
  pointer: '<path d="M5 3l13 7.5-5.5 1.5-2.5 5.5z"/>',
  wrench: '<path d="M14.5 4a4.5 4.5 0 0 0-4.3 5.8L3.5 16.5 7.5 20.5l6.7-6.7A4.5 4.5 0 0 0 20 9.5l-3 3-3-.5-.5-3 3-3a4.5 4.5 0 0 0-2-1z"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>',
};
const E = {
  '↻': 'refresh', '▶': 'play', '◀': 'back', '⏸': 'pause', '■': 'stop', '⏮': 'first', '⏭': 'last', '💾': 'save', '📂': 'folder', '📁': 'folder',
  '🗑': 'trash', '🖼': 'image', '🌄': 'image', '⏳': 'hourglass', '🔇': 'mute', '🔊': 'sound', '🎧': 'headphones', '➕': 'plus',
  '🔍': 'search', '📌': 'pin', '🧩': 'layers', '👁': 'eye', '🙈': 'eyeOff', '🎵': 'music', '♪': 'music', '📷': 'camera', '🎥': 'video',
  '⚠': 'alert', '📐': 'ruler', '🐢': 'slow', '🧍': 'person', '🎬': 'film', '☀': 'sun', '🔤': 'type', '➜': 'arrowRight',
  '⬆': 'arrowUp', '⬇': 'arrowDown', '🎚': 'sliders', '✏': 'pencil', '✎': 'pencil', '📦': 'box', '📝': 'note', '💬': 'chat',
  '🔒': 'lock', '🔓': 'unlock', '❌': 'x', '✂': 'scissors', '🎞': 'strip', '📚': 'library', '⛶': 'maximize', '🆕': 'sparkle',
  '⚙': 'gear', 'ℹ': 'info', '❔': 'help', '📄': 'file', '🎨': 'palette', '👆': 'pointer', '🔧': 'wrench', '▦': 'grid',
};
const RE = new RegExp(`(${Object.keys(E).join('|')})️?`, 'u');
const RE_ALL = new RegExp(RE.source, 'gu');
const NS = 'http://www.w3.org/2000/svg';

export function icon(name, size = 16) {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of [['viewBox', '0 0 24 24'], ['width', size], ['height', size], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['class', 'ic']]) s.setAttribute(k, v);
  s.innerHTML = P[name] || '';
  return s;
}
// the text without its emoji (for tooltips, <option> and other plain-text places)
export const plain = s => String(s).replace(RE_ALL, '').replace(/^\s+/, '');

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS']);
function swapText(node) {
  const el = node.parentNode; if (!el || SKIP.has(el.nodeName) || el.closest?.('svg, [contenteditable]')) return;
  const text = node.nodeValue; if (!RE.test(text)) return;
  if (el.nodeName === 'OPTION' || el.nodeName === 'TITLE') { node.nodeValue = plain(text); return; }
  const frag = document.createDocumentFragment(); let last = 0;
  for (const m of text.matchAll(RE_ALL)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    frag.append(icon(E[m[1]])); last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(text.slice(last));
  el.replaceChild(frag, node);
}
function swapTree(root) {
  if (root.nodeType === 3) return swapText(root);
  if (root.nodeType !== 1) return;
  if (root.title && RE.test(root.title)) root.title = plain(root.title);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), todo = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) { if (RE.test(n.nodeValue)) todo.push(n); } else if (n.title && RE.test(n.title)) n.title = plain(n.title); }
  todo.forEach(swapText);
}
export function startIcons(root = document.body) {
  swapTree(root);
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') swapText(m.target);
      else if (m.type === 'attributes') { if (RE.test(m.target.title || '')) m.target.title = plain(m.target.title); }
      else m.addedNodes.forEach(swapTree);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title'] });
  document.title = plain(document.title);
}
