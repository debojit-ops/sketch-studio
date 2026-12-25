// The first page: how Instagram and the website are doing
import { h, icon, pills } from './ui.js';
import { columns, line, rowsChart, short } from './charts.js';

const POST = '#2c50c4', REEL = '#d9720f', DAY = 86400_000;
const RANGES = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [0, 'All time']], METRICS = { likes: 'likes', comments: 'comments', views: 'views', reach: 'accounts reached', saves: 'saves', shares: 'shares' }, NAMES = { likes: 'Likes', comments: 'Comments', views: 'Views', reach: 'Reach', saves: 'Saves', shares: 'Shares' };
const date = (d, o) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...o });
// The Library's Reels, by theme, so their results can be compared
export const THEMES = { scam: 'Scams and safety', ai: 'Everyday AI', app: 'How apps work', career: 'Career' };
const MOVES = { match: 'A shape turns into another', 'split-screen': 'Split screen', character: 'A character that acts' };
const view = { range: 30, metric: null, tab: 'instagram' };

export function dashboard({ stats, website, seriesName, ago, many, redraw }) {
  const posts = Object.values(stats?.posts ?? {}).sort((a, b) => a.at.localeCompare(b.at)), days = Object.entries(stats?.days ?? {}).sort(([a], [b]) => a.localeCompare(b)), has = !!stats?.insights, metric = view.metric && (has || ['likes', 'comments'].includes(view.metric)) ? view.metric : has ? 'views' : 'likes';
  const from = view.range ? Date.now() - view.range * DAY : 0, shown = posts.filter(p => Date.parse(p.at) >= from), inRange = days.filter(([d]) => Date.parse(d) >= from - DAY), sum = k => shown.reduce((n, p) => n + (p[k] ?? 0), 0), lessons = (website?.index ?? []).filter(l => !l.hidden), newLessons = lessons.filter(l => Date.parse(l.posted) >= from);
  const now = days.at(-1)?.[1], first = inRange[0]?.[1], grown = now && first && inRange.length > 1 ? now.followers - first.followers : null, period = view.range ? `in the last ${view.range} days` : 'in all';
  const tile = (label, value, note, tone) => h('div', { class: 'tile' }, h('p', { class: 'label' }, label), h('p', { class: 'big' }, value), h('p', { class: `note ${tone ?? ''}` }, note));
  const pick = (label, options, value, set) => h('label', { class: 'filter' }, h('span', {}, label), h('select', { onchange: e => { set(e.target.value); redraw(); } }, options.map(([v, n, off]) => h('option', { value: v, disabled: !!off, ...(String(v) === String(value) && { selected: true }) }, n))));
  const kind = p => (p.kind === 'reel' ? 'Reel' : 'Post'), best = [...shown].filter(p => p[metric] !== undefined).sort((a, b) => b[metric] - a[metric]).slice(0, 5);
  const groups = Object.values(shown.reduce((o, p) => { const k = p.kind === 'reel' ? (THEMES[p.theme] ? `Reels: ${THEMES[p.theme]}` : 'Daily Reels') : seriesName(p.series) ?? 'Other posts'; (o[k] ??= { label: k, reel: p.kind === 'reel', n: 0, total: 0, colour: p.kind === 'reel' ? REEL : POST }).n++; o[k].total += p[metric] ?? 0; return o; }, {})).map(g => ({ ...g, value: g.total / g.n, note: many(g.n, g.reel ? 'Reel' : 'post') })).sort((a, b) => b.value - a.value);
  const perDay = (() => { const oldest = Math.min(Date.now(), ...lessons.map(l => Date.parse(l.posted))), span = Math.min(view.range || 30, 30, Math.max(7, Math.ceil((Date.now() - oldest) / DAY) + 1)), out = []; for (let i = span - 1; i >= 0; i--) { const t = Date.now() - i * DAY, k = date(t, { year: 'numeric' }); out.push({ label: date(t), full: date(t, { weekday: 'long' }), value: lessons.filter(l => date(l.posted, { year: 'numeric' }) === k).length, colour: POST }); } return out; })();
  // One sentence on what stands out, only when one kind is clearly ahead
  const [top, second] = groups, others = groups.slice(1), rest = others.reduce((n, g) => n + g.total, 0) / Math.max(1, others.reduce((n, g) => n + g.n, 0)), ahead = second && top.value > second.value;
  const instagram = () => [
    h('div', { class: 'tiles' },
      tile('Followers', short(now?.followers), grown === null ? 'Counting starts today' : `${grown >= 0 ? '+' : ''}${grown} ${period}`, grown > 0 ? 'up' : ''), has && tile('Views', short(sum('views')), period), has && tile('Reach', short(sum('reach')), `added up over posts, ${period}`), tile('Likes', short(sum('likes')), period), tile('Comments', short(sum('comments')), period), tile('Published', short(shown.length), `${many(shown.filter(p => p.kind !== 'reel').length, 'post')}, ${many(shown.filter(p => p.kind === 'reel').length, 'Reel')}`)),
    ahead && h('div', { class: 'insight' }, icon('dashboard'), h('p', {}, h('strong', {}, `${top.label} did best. `), `${short(top.value)} ${METRICS[metric]} each on average, against ${short(rest)} for everything else.${top.n < 5 ? ` That is from only ${top.note}, so it may change.` : ''}`)),
    h('div', { class: 'charts' },
      columns({ title: `${NAMES[metric]} on each post`, sub: 'The newest is on the right. Choose one to open it.', legend: [['Post', POST], ['Reel', REEL]], unit: METRICS[metric], head: ['Post', 'Kind', NAMES[metric]], empty: !shown.length && `Nothing was published ${period}.`,
        bars: shown.slice(-30).map(p => ({ label: date(p.at), full: p.title, kind: kind(p), value: p[metric] ?? 0, colour: p.kind === 'reel' ? REEL : POST, href: p.link, more: [[kind(p), date(p.at)], ...(metric === 'likes' ? [] : [[short(p.likes), 'likes']]), ...(p.watch ? [[`${Math.round(p.watch / 1000)} s`, 'watched on average']] : [])] })) }),
      line({ title: 'Followers', sub: 'At the end of each day', colour: POST, unit: 'followers', empty: inRange.length < 2 && 'This chart starts tomorrow. It needs at least two days of numbers.', points: inRange.map(([d, v]) => ({ label: date(d), full: date(d, { weekday: 'long' }), value: v.followers })) }),
      rowsChart({ title: 'What works best', sub: `Average ${METRICS[metric]} for each kind of Reel and post`, unit: METRICS[metric], items: groups, empty: !groups.length && 'This fills up as posts go out.' }),
      h('section', { class: 'chart' }, h('header', {}, h('h3', {}, 'Top 5'), h('p', { class: 'hint' }, `By ${METRICS[metric]}, ${period}`)), best.length ? h('ol', { class: 'top5' }, best.map(p => h('li', {}, h('a', { href: p.link, target: '_blank', rel: 'noopener' }, p.title), h('span', { class: 'state' }, `${kind(p)}, ${date(p.at)}`), h('strong', {}, short(p[metric]))))) : h('div', { class: 'empty' }, h('p', {}, 'Nothing to rank yet.')))),
    (stats?.inspired || stats?.ideas?.length > 0) && h('div', { class: 'charts' },
      stats.inspired && rowsChart({ title: 'Do popular videos help us?', sub: `Average ${stats.inspired.by === 'views' ? 'views' : 'score (likes, plus comments, saves and shares counted extra)'} of Library Reels, all time`, unit: stats.inspired.by === 'views' ? 'views' : 'points', items: [['Inspired by a popular video', stats.inspired.inspired], ['Other Library Reels', stats.inspired.others]].map(([label, s]) => ({ label, value: s.average, note: many(s.reels, 'Reel'), colour: REEL })) }),
      stats.ideas?.length > 0 && h('section', { class: 'chart' }, h('header', {}, h('h3', {}, 'Editing ideas to build'), h('p', { class: 'hint' }, 'Used in popular videos, but our video maker cannot do them yet')), h('ol', { class: 'top5' }, stats.ideas.map(i => h('li', {}, h('span', {}, MOVES[i.name] ?? i.how), h('span', { class: 'state' }, MOVES[i.name] && `${i.how} `, i.links.slice(0, 3).map((l, n) => [n > 0 && ', ', h('a', { href: l, target: '_blank', rel: 'noopener' }, `Example ${n + 1}`)])), h('strong', {}, many(i.links.length, 'video'))))))),
    stats?.strategy && h('section', { class: 'card' }, h('h2', {}, 'This week\'s plan'), h('p', {}, stats.strategy.note), h('p', { class: 'hint' }, `Decided ${ago(stats.strategy.updated)}. The mix you set in Settings stays the starting point. It is only nudged, at most ×0.7 to ×1.4, once a week.`)),
    stats && !has && h('details', { class: 'aside' }, h('summary', {}, 'Views, reach, saves and shares are not switched on'), h('p', {}, 'Instagram needs one more permission for them: instagram_manage_insights. They appear here by themselves once the login has it.')),
  ];
  const site = () => (website?.error ? [h('div', { class: 'empty' }, h('p', {}, website.error))] : [
    h('div', { class: 'tiles' }, tile('Lessons live', short(lessons.length), lessons.length < 150 ? `${150 - lessons.length} to go until 150` : 'Past the goal of 150'), tile('New lessons', short(newLessons.length), period), h('div', { class: 'tile' }, h('p', { class: 'label' }, 'Visitors'), h('p', { class: 'note' }, 'Counted by Cloudflare.'), h('a', { class: 'btn', href: 'https://dash.cloudflare.com/?to=/:account/web-analytics', target: '_blank', rel: 'noopener' }, 'Open visitor numbers', icon('out')))),
    h('div', { class: 'charts one' }, columns({ title: 'New lessons each day', unit: 'lessons', head: ['Day', 'Lessons'], bars: perDay }))]);
  return [
    h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Dashboard'), h('p', {}, view.tab === 'website' ? 'How many lessons are going out.' : stats ? `Numbers from ${ago(stats.updated)}. They are read about every 6 hours.` : 'The first Instagram numbers arrive within a few hours.')),
      h('div', { class: 'filters' }, pick('Time', RANGES, view.range, v => { view.range = +v; }), view.tab === 'instagram' && pick('Compare by', Object.entries(NAMES).map(([k, n]) => [k, n, !has && !['likes', 'comments'].includes(k)]), metric, v => { view.metric = v; }))),
    pills('Which numbers', [['instagram', 'Instagram'], ['website', 'Website']], view.tab, t => { view.tab = t; redraw(); }, 'tabs'),
    h('div', { class: 'stack' }, view.tab === 'website' ? site() : instagram()),
  ];
}
