// Shows what a command will do straight away, while GitHub carries it out. The real data replaces this as soon as it arrives.
import { sameDayPlan, seriesFor } from './lib/schedule.js';
import { predict3d } from './machine.js';

export function predict(data, c, today) {
  const s = data.state, e = data.queue.find(p => p.id === c.id);
  const release = () => {
    for (const d of Object.values(s.days)) d.posts = d.posts.filter(p => p.id !== c.id || p.state !== 'waiting');
    s.pinned = s.pinned.filter(p => p.id !== c.id); s.now = s.now.filter(x => x !== c.id);
  };
  const move = (from, to) => { const p = data[from].find(x => x.id === c.id); if (p) { data[from] = data[from].filter(x => x !== p); data[to] = [...data[to], p]; } };
  if (c.do === 'brake' && data.settings.machine) return Object.assign(data.settings.machine, { on: c.on, brake: { five_hour: c.five_hour, seven_day: c.seven_day } });
  if (c.do.startsWith('3d-')) return predict3d(data, c);
  switch (c.do) {
    case 'pause': s.paused = true; break;
    case 'resume': s.paused = false; break;
    case 'approve': for (const p of s.days[c.day]?.posts ?? []) if (p.state === 'waiting' && (!c.ids || c.ids.includes(p.id))) p.ok = true; break;
    case 'now': if (e) { release(); s.now.push(c.id); } break;
    case 'catchup': s.now.push(...(s.days[today]?.posts ?? []).filter(p => p.state === 'waiting' && c.ids?.includes(p.id)).map(p => p.id)); break;
    case 'reel-post': s.reels = [...(s.reels ?? []).filter(r => r.name !== c.name), { name: c.name, now: true }]; break;
    case 'reel-approve': case 'reel-change': case 'reel-skip': case 'reel-use': case 'reel-cancel': case 'reel-now': case 'reel-first': {
      const r = data.reels?.find(x => x.name === c.name); if (!r) break;
      if (c.do === 'reel-approve') { r.check.approved = new Date().toISOString(); s.reelOks = (s.reelOks ?? 0) + 1; }
      if (c.do === 'reel-change') Object.assign(r.check, { approved: null, change: c.say });
      if (c.do === 'reel-use') r.story.use = true;
      if (c.do === 'reel-cancel') { if (r.check?.change) delete r.check.change; else delete r.story.use; }
      if (c.do === 'reel-now') s.making = [...(s.making ?? []), { key: c.name }];
      if (c.do === 'reel-first') for (const x of data.reels) if (x.video) x.video.first = x === r;
      if (['reel-change', 'reel-skip'].includes(c.do)) s.reels = (s.reels ?? []).filter(x => x.name !== c.name);
      if (c.do === 'reel-skip') data.reels = data.reels.filter(x => x !== r);
      break;
    }
    case 'reel-time': s.reels = [...(s.reels ?? []).filter(r => r.name !== c.name), { name: c.name, day: c.day, time: c.time }]; break;
    case 'reel-untime': s.reels = (s.reels ?? []).filter(r => r.name !== c.name); break;
    case 'popular-now': s.making = [...(s.making ?? []), { key: `popular:${c.video}` }]; break;
    case 'popular-cancel': { const n = data.popular?.find(x => x.id === c.video); if (n) n.picked = false; break; }
    case 'popular-make': { const n = data.popular?.find(x => x.id === c.video); if (n) n.picked = true; break; }
    case 'unplan': release(); break;
    case 'skip': release(); move('queue', 'skipped'); break;
    case 'restore': move('skipped', 'queue'); break;
    case 'schedule':
      if (!e) break;
      release();
      if (s.days[c.day] || c.day === today) sameDayPlan(s.days[c.day] ??= { needsOk: false, posts: [] }).posts.push({ time: c.time, id: c.id, topic: e.topic, state: 'waiting', ok: true });
      else s.pinned.push({ id: c.id, day: c.day, time: c.time });
      break;
    case 'save': if (e) Object.assign(e, { post: c.post, unchecked: true, concerns: undefined, images: undefined }); break;
    case 'write': s.orders.push(...c.topics.map(t => ({ kind: 'write', title: t.title, series: t.series || seriesFor(t.title), tries: 0 }))); break;
    case 'revise': case 'recheck': if (e) s.orders.push({ kind: c.do, id: c.id, slide: c.slide, title: e.topic, tries: 0 }); break;
    case 'settings':
      Object.assign(data.settings.schedule, { times: c.times, first_times: c.times, days_off: c.days_off, approval: c.approval });
      for (const x of data.settings.series) x.off = c.series_off.includes(x.id);
  }
}
