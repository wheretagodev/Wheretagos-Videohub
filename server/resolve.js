// "Export for Resolve": the film's newest video as an OpenTimelineIO timeline (DaVinci Resolve 18.5+: File > Import >
// Timeline) with the scenes and review notes as markers, plus the same markers as an EDL (Timeline > Import > Timeline
// Markers from EDL) for Resolve versions or other editors that do not read OTIO markers. Files go to <project>/export/.
// The timeline starts at 01:00:00:00, Resolve's default, so both files line up on an existing timeline too.
import fs from 'node:fs';
import path from 'node:path';

const START = 3600;   // seconds: 01:00:00:00
const rt = (value, rate) => ({ OTIO_SCHEMA: 'RationalTime.1', value, rate });
const range = (start, dur, rate) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: rt(start, rate), duration: rt(dur, rate) });
const noteColor = n => (n.status === 'fixed' || n.status === 'approved' ? 'GREEN' : 'RED');
const EDL_COLOR = { BLUE: 'ResolveColorBlue', RED: 'ResolveColorRed', GREEN: 'ResolveColorGreen' };

// markers in film seconds: scenes (blue, their whole length) and notes (red open / green fixed, a frame or their range)
export function markersOf({ scenes = [], notes = [], fps }) {
  const one = 1 / fps;
  return [
    ...scenes.map(s => ({ name: s.name, t: +s.t0 || 0, d: Math.max(one, (+s.t1 || 0) - (+s.t0 || 0)), color: 'BLUE', comment: 'Scene' })),
    ...notes.map(n => ({ name: `#${n.id} ${String(n.text || '').replace(/\s+/g, ' ').slice(0, 60)}`, t: +(n.at ?? n.t) || 0, d: n.t2 != null ? Math.max(one, n.t2 - n.t) : one, color: noteColor(n), comment: String(n.text || '') + (n.reply ? `\nFix: ${n.reply}` : '') })),
  ].sort((a, b) => a.t - b.t);
}

export function buildOtio({ name, video, fps, dur, markers }) {
  const f = s => Math.round(s * fps);
  return {
    OTIO_SCHEMA: 'Timeline.1', name, global_start_time: rt(START * fps, fps), metadata: {},
    tracks: {
      OTIO_SCHEMA: 'Stack.1', name: 'tracks', metadata: {}, markers: [], effects: [], source_range: null,
      children: ['Video', 'Audio'].map(kind => ({
        OTIO_SCHEMA: 'Track.1', name: kind === 'Video' ? 'V1' : 'A1', kind, metadata: {}, effects: [], source_range: null,
        markers: [],
        children: [{
          OTIO_SCHEMA: 'Clip.2', name: path.basename(video), metadata: {}, effects: [],
          markers: kind === 'Video' ? markers.map(m => ({ OTIO_SCHEMA: 'Marker.2', name: m.name, color: m.color, comment: m.comment, metadata: {}, marked_range: range(f(m.t), Math.max(1, f(m.d)), fps) })) : [],
          source_range: range(0, f(dur), fps),
          media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: 'ExternalReference.1', name: path.basename(video), metadata: {}, target_url: 'file:///' + video.replace(/\\/g, '/').replace(/^\/+/, ''), available_range: range(0, f(dur), fps) } },
          active_media_reference_key: 'DEFAULT_MEDIA',
        }],
      })),
    },
  };
}

// Resolve's own marker EDL layout: one event per marker, record in = marker start, |D: = duration in frames
export function buildMarkerEdl({ name, fps, markers }) {
  const fr = Math.round(fps);
  const tc = s => { let n = Math.round((START + s) * fps); const ff = n % fr; n = (n - ff) / fr; const p = x => String(x).padStart(2, '0'); return `${p(Math.floor(n / 3600))}:${p(Math.floor(n / 60) % 60)}:${p(n % 60)}:${p(ff)}`; };
  const lines = [`TITLE: ${name}`, 'FCM: NON-DROP FRAME', ''];
  markers.forEach((m, i) => {
    const a = tc(m.t), b = tc(m.t + 1 / fps), clean = s => s.replace(/[|\s]+/g, ' ').trim();
    lines.push(`${String(i + 1).padStart(3, '0')}  001      V     C        ${a} ${b} ${a} ${b}  `, ` |C:${EDL_COLOR[m.color]} |M:${clean(m.name)} |D:${Math.max(1, Math.round(m.d * fps))}`, '');
  });
  return lines.join('\r\n');
}

export function exportResolve(p, { scenes, notes }) {
  const o = p.outputs.find(x => x.rel === p.latest);
  if (!o) throw Object.assign(new Error('This film has no rendered video yet: render it first, then export for Resolve.'), { code: 400 });
  const fps = o.fps || p.render?.fps || 30, dur = o.dur || p.render?.dur || 0;
  if (!dur) throw Object.assign(new Error('The length of the newest video is unknown; rescan the project and try again.'), { code: 400 });
  const name = (p.title || p.name).replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'film';
  const markers = markersOf({ scenes, notes, fps });
  const dir = path.join(p.path, 'export'); fs.mkdirSync(dir, { recursive: true });
  const otio = path.join(dir, name + '.otio'), edl = path.join(dir, name + '_markers.edl');
  fs.writeFileSync(otio, JSON.stringify(buildOtio({ name, video: o.path, fps, dur, markers }), null, 1));
  fs.writeFileSync(edl, buildMarkerEdl({ name, fps, markers }));
  return { ok: true, otio, edl, video: o.path, markers: markers.length };
}
