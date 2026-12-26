// The Library's "Popular topics": tech videos of others that passed half a million views, how they are made, and what of it we can do
import { h, button } from './ui.js';
import { short } from './charts.js';

export const LEAST = 500_000;
// What our own video maker has for each move, in plain words. Keep in step with HAVE in reels/study.mjs.
const OURS = { slide: 'slide', 'push-up': 'push up', 'zoom-through': 'zoom through', 'page-turn': 'notebook page turn', wipe: 'marker wipe', cut: 'quick cut', pop: 'things pop in', 'draw-on': 'lines that draw themselves', 'count-up': 'running number', 'grow-bar': 'growing bar', travel: 'something moves along a path', layers: 'a thing that opens into its parts', highlight: 'marker highlight', 'camera-push': 'slow zoom' };
const MISSING = { match: 'a shape that turns into another', 'split-screen': 'split screen', character: 'a character that acts' };
const SITES = { youtube: 'YouTube', instagram: 'Instagram' };

// One we already made a Reel of leaves the list: it is under Reels to post, or on Instagram. What was chosen comes first.
export const popularList = data => (data.popular ?? []).filter(n => !n.skip && !n.used && n.views >= LEAST).sort((a, b) => !!b.picked - !!a.picked || b.views - a.views);
const names = (moves, from) => [...new Set(moves.map(m => from[m.kind]).filter(Boolean))].join(', ');

export function popularCard(n, { make, on, making, now, cancel }) {
  const s = n.study, moves = s ? [...s.transitions, ...s.motions] : [], hows = l => l.map(m => m.how.replace(/\.$/, '')).join('; '), times = n.usual ? n.views / n.usual : 0;
  const rows = s && [['Opening', s.hook], ['Explaining', s.explaining], ['Scene changes', hows(s.transitions)], ['Movement', hows(s.motions)], ['Pace', `A new picture about every ${s.scene_seconds} seconds`], ['Subtitles', s.captions], ['Ending', s.ending], ['Why it worked', s.why_it_worked]].filter(([, v]) => v);
  const ours = names(moves, OURS), missing = names(moves, MISSING);
  return h('article', { class: 'reel-card' }, h('h3', {}, s?.topic || n.title),
    h('p', {}, h('span', { class: 'flag' }, `${short(n.views)} views on ${SITES[n.site] ?? n.site}`), s && h('span', { class: 'flag' }, s.everybody === false ? 'For developers' : 'For everyone')),
    h('p', { class: 'state' }, `${n.creator} usually gets ${short(n.usual)}`, times >= 2 && `, so this got ${Math.round(times)} times the usual`, '. ', h('a', { href: n.link, target: '_blank', rel: 'noopener' }, `Watch it on ${SITES[n.site] ?? n.site}`)),
    s ? h('details', {}, h('summary', {}, 'How it is made'), h('dl', { class: 'made' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))) : h('p', { class: 'hint' }, 'Instagram Reels give their topic and views only. Watch it to see how it is made.'),
    ours && h('p', { class: 'state' }, h('strong', {}, 'In our style: '), ours, '.', missing && ` We cannot do this yet: ${missing}.`),
    making(n) ? [h('p', {}, h('span', { class: 'flag go' }, 'Being made now')), h('p', { class: 'hint' }, 'Usually ready within an hour, under Reels to post. You can leave this page.')]
      : n.picked ? [h('p', {}, h('span', { class: 'flag go' }, 'Will be made tonight')), h('div', { class: 'acts' }, now && button('Make right now', () => now(n), { icon: 'play' }), button('Cancel', () => cancel(n)))] : h('div', { class: 'acts' }, n.refused && h('p', { class: 'hint' }, 'No official source confirmed the facts, so it was not made.'), on && button(n.refused ? 'Try again' : 'Make our version', () => make(n), { icon: 'plus' })));
}
