// What the agent is doing, drawn on the review page: a cursor with the agent's mark glides to the thing it touches
// (a note card, the scene it edits on the timeline, the Render button, the video) and a short feed lists the steps.
// Everything comes from the hub's own events (server/tools.js reports each hub_* call; the live watcher reports
// changed files), so it costs the agent no tokens. Settings → "Show what the agent is doing" turns it off.
import { h, onHubEvent } from '../app.js';
import { agentName } from '../agent.js';

const SAY = {
  hub_notes: n => n.length ? `opened notes ${n.map(i => '#' + i).join(', ')}` : 'read the notes',
  hub_note_update: n => `marked ${n.map(i => '#' + i).join(', ')} fixed`,
  hub_live: () => 'opened the live preview', hub_snap: () => 'checked stills (contact sheet)',
  hub_render: (n, m) => `queued a ${m || ''} render`.replace('  ', ' '), hub_job: () => 'is watching the render',
  hub_project: () => 'read the project', hub_sounds: () => 'looked for sounds',
};
// the agent's mark: a small sunburst (Claude) in the cursor's tag
const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#d97757">' + Array.from({ length: 8 }, (_, i) =>
  `<rect x="11" y="2" width="2" height="9" rx="1" transform="rotate(${i * 45} 12 12)"/>`).join('') + '</g></svg>';

export function createAgentCursor({ projectId, host, find, enabled = () => true }) {
  const tag = h('span', { class: 'ag-tag' }), mark = h('span', { class: 'ag-mark' }), what = h('small', {});
  mark.innerHTML = MARK; tag.append(mark, h('b', {}, agentName()), what);
  const arrow = h('span', { class: 'ag-arrow' });
  arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z"/></svg>';
  const cursor = h('div', { class: 'ag-cursor', hidden: true, 'aria-hidden': 'true' }, arrow, tag);
  const feed = h('div', { class: 'ag-feed', hidden: true, role: 'log', 'aria-label': agentName() + ' activity' });
  host.append(cursor, feed);
  let hideT = 0, items = [];

  function say(text) {
    items = [{ text, at: Date.now() }, ...items].slice(0, 4);
    feed.replaceChildren(...items.map((it, i) => h('div', { class: i ? 'old' : '' }, h('span', { class: 'dot' }), h('span', {}, text === it.text && i === 0 ? h('b', {}, agentName() + ' ') : '', it.text))));
    feed.hidden = false;
  }
  // glide to an element (or a point in the host) and say what is happening there
  function point(target, text) {
    if (!enabled()) return;
    const hr = host.getBoundingClientRect();
    let x = hr.width / 2, y = hr.height / 2;
    const r = target?.getBoundingClientRect ? target.getBoundingClientRect() : target;
    if (r && r.width != null) { x = r.left - hr.left + Math.min(r.width * 0.5, 60); y = r.top - hr.top + Math.min(r.height * 0.5, 24); }
    else if (r && r.x != null) { x = r.x; y = r.y; }
    cursor.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    what.textContent = text; cursor.hidden = false; say(text);
    target?.classList?.add('ag-busy'); setTimeout(() => target?.classList?.remove('ag-busy'), 2500);
    clearTimeout(hideT); hideT = setTimeout(() => { cursor.hidden = true; feed.hidden = true; }, 12000);
  }

  const offA = onHubEvent('agent', ev => {
    if (!ev || ev.project !== projectId) return;
    const text = (SAY[ev.tool] || (() => ev.tool.replace(/^hub_/, '').replace(/_/g, ' ')))(ev.notes || [], ev.mode);
    const target = ev.notes?.length ? find.note(ev.notes[0]) : ev.tool === 'hub_render' || ev.tool === 'hub_job' ? find.render() : find.video();
    point(target, text);
  });
  const offL = onHubEvent('live-changed', ev => {
    if (!ev || ev.project !== projectId || !ev.files?.length) return;
    const file = ev.files.find(f => /\.(js|json|html)$/i.test(f)) || ev.files[0];
    point(find.scene(file) || find.video(), `editing ${file}${ev.files.length > 1 ? ` (+${ev.files.length - 1})` : ''}`);
  });
  return { destroy() { offA(); offL(); clearTimeout(hideT); cursor.remove(); feed.remove(); }, point };
}
