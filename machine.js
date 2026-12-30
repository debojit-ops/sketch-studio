// The "3D Reels" page: choose a topic, listen to the script, then watch the finished video. The steps are carried out by reels/machine.mjs.
import { h, button, confirm, dialog, icon, menu, pills } from './ui.js';

const filmOf = (data, name) => data.films.find(f => f.name === name);
export const is3d = (data, name) => !!filmOf(data, name);
/** Which step a film is at. The video's own state comes from the usual Reel cards. */
export const stepOf = (data, f) => { const r = data.reels.find(x => x.name === f.name); return r?.posted ? 'posted' : r?.video ? 'watch' : f.stage; };
export const openIdeas = data => data.ideas.filter(i => !is3d(data, i.id));
export const needsYou = data => data.films.filter(f => ['listen', 'watch'].includes(stepOf(data, f))).length;

let tab = '', own = '', place = '';
// The AI also uses colour names that browsers do not know
const PAINT = { scarlet: '#ff2400', amber: '#ffbf00', steelgrey: '#71797e', brass: '#b5a642', copper: '#b87333', saffron: '#f4c430', ochre: '#cc7722', charcoal: '#36454f', mint: '#98ff98', lemon: '#fff44f', rust: '#b7410e', jutebrown: '#a67b5b', leafgreen: '#4c9a2a', tomatored: '#ff6347', neongreen: '#39ff14' };
const paint = c => { const k = c.toLowerCase().replace(/[^a-z]/g, ''); return PAINT[k] ?? (globalThis.CSS?.supports('color', k) ? k : '#999'); };
const look = w => w && h('p', { class: 'world' }, icon('site'), h('span', {}, [w.place, w.time, w.weather].filter(Boolean).join(', ')), (w.colours ?? []).slice(0, 3).map(c => h('i', { class: 'swatch', title: c, style: `background:${paint(c)}` })));
const minutes = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

function ideaCard(i, ask) {
  return h('article', { class: 'reel-card' }, h('div', { class: 'idea-top' }, h('h3', {}, i.title), h('span', { class: 'score', title: 'How likely people are to stop and share, out of 100' }, i.heat)),
    h('p', { class: 'question' }, i.question), h('p', { class: 'state' }, i.why), look(i.world),
    h('details', {}, h('summary', {}, 'What happens inside'), h('dl', { class: 'made' }, h('dt', {}, 'What goes wrong'), h('dd', {}, i.villain), h('dt', {}, 'What we see'), h('dd', {}, i.inside), i.source && [h('dt', {}, 'Source'), h('dd', {}, i.source)])),
    h('div', { class: 'acts' }, button('Make this Reel', () => ask({ do: '3d-pick', idea: i.id }), { kind: 'main', icon: 'plus' })));
}

function filmCard(f, r, ask, ago) {
  const step = f.stage, story = r?.story, open = r?.check?.open ?? [];
  const change = async () => {
    const box = h('textarea', { rows: 4, id: 'say3d', maxlength: 1000 });
    const say = await dialog('What should change?', close => h('div', { class: 'field' }, h('label', { for: 'say3d' }, 'Say it in your own words. The script is rewritten, checked and recorded again.'), box, h('footer', {}, button('Cancel', () => close()), button('Change it', () => close(box.value.trim()), { kind: 'main' }))));
    if (say) ask({ do: '3d-change', name: f.name, say });
  };
  const ok = async () => { if (!open.length || await confirm('Approve it with open notes?', `The fact check left ${open.length} ${open.length === 1 ? 'note' : 'notes'}, listed on the card.`, 'Approve anyway')) ask({ do: '3d-ok', name: f.name }); };
  const drop = async () => { if (await confirm('Drop this Reel?', `“${f.title}” will not be made.`, 'Drop it')) ask({ do: '3d-drop', name: f.name }); };
  const flag = { wanted: f.problem ? ['bad', 'Stopped'] : ['', 'Waiting for the night'], listen: ['late', 'Listen and decide'], build: ['next', 'Building the 3D scenes'] }[step];
  return h('article', { class: 'reel-card' }, h('h3', {}, f.title), h('p', {}, h('span', { class: `flag ${flag[0]}` }, flag[1]), f.length && step !== 'wanted' && h('span', { class: 'state' }, minutes(f.length))), look(f.world),
    step === 'wanted' && h('p', { class: 'hint' }, f.problem ? `${f.problem} It is tried again by itself.` : 'Your computer makes it at night: script, fact check, voice and 3D film. The finished video appears here for you to watch.'),
    step === 'build' && h('p', { class: 'hint' }, f.problem ? `Last try: ${f.problem}` : 'Script and voice are ready. Your computer builds the 3D scenes at night. The finished video appears here for you to watch.'),
    step !== 'wanted' && f.voice && h('audio', { controls: true, preload: 'none', src: f.voice.sound }),
    story && step !== 'wanted' && h('details', { open: step === 'listen' }, h('summary', {}, 'The script'), h('ol', { class: 'script3d' }, story.scenes.map(s => h('li', {}, h('p', {}, s.say), s.see && h('small', {}, s.see))))),
    story && step !== 'wanted' && h('details', {}, h('summary', {}, 'The caption'), h('p', { class: 'caption-text' }, story.caption)),
    open.length > 0 && step !== 'wanted' && h('details', { open: step === 'listen' }, h('summary', {}, `Notes from the fact check (${open.length})`), h('ul', { class: 'notes3d' }, open.map(o => h('li', {}, h('p', {}, o.problem), o.fix && h('small', {}, `Suggested: ${o.fix}`))))),
    h('div', { class: 'acts' }, step === 'listen' && [button('Approve', ok, { kind: 'main', icon: 'check' }), button('Ask for a change', change), menu(`More for ${f.title}`, [['Record the voice again', () => ask({ do: '3d-voice', name: f.name })], ['Drop this Reel', drop, 'danger']])],
      step === 'wanted' && f.problem && [button('Try again now', () => ask({ do: '3d-retry', name: f.name })), button('Drop it', drop)], step === 'build' && menu(`More for ${f.title}`, [['Drop this Reel', drop, 'danger']])));
}

export function machinePage({ data, ask, ago, videoCard, render }) {
  const reel = f => data.reels.find(r => r.name === f.name), at = (...steps) => data.films.filter(f => steps.includes(stepOf(data, f))), ideas = openIdeas(data), looking = !!data.state.d3?.ideas || /ideas/.test(data.state.d3?.key ?? '') && Date.now() - Date.parse(data.state.d3.sent) < 25 * 60_000 && !(Date.parse(data.found ?? 0) > Date.parse(data.state.d3.sent));
  const mine = f => filmCard(f, reel(f), ask, ago), video = f => videoCard(reel(f));
  const title = h('input', { id: 'own3d', type: 'text', maxlength: 120, value: own, placeholder: 'Lift ka close button: sach ya jhooth?', oninput: e => { own = e.target.value; go.disabled = own.trim().length < 3; } }), where = h('input', { id: 'place3d', type: 'text', maxlength: 80, value: place, placeholder: 'Old apartment building, at night', oninput: e => { place = e.target.value; } });
  const go = button('Write this one', () => { const c = { do: '3d-own', title: own.trim(), place: place.trim() }; own = place = ''; ask(c); }, { kind: 'main', icon: 'create', disabled: own.trim().length < 3 });
  const tabs = {
    ideas: ['Ideas', ideas.length, () => [h('div', { class: 'row3d' }, h('p', { class: 'hint' }, looking ? 'Looking for new ideas. This takes a few minutes.' : ideas.length ? `Found ${ago(data.found)}. The number is how likely people are to stop and share, out of 100.` : 'No ideas yet.'), button('Find new ideas', () => ask({ do: '3d-ideas' }), { disabled: looking })),
      h('div', { class: 'reel-list' }, ideas.map(i => ideaCard(i, ask))),
      h('details', { class: 'composer', open: !!own }, h('summary', {}, 'Use my own topic'), h('div', { class: 'field' }, h('label', { for: 'own3d' }, 'Topic or question'), title), h('div', { class: 'field' }, h('label', { for: 'place3d' }, 'Where it plays (optional)'), where), go)]],
    you: ['Needs you', at('listen', 'watch').length, () => [...at('watch').map(video), ...at('listen').map(mine)], 'Nothing is waiting for you.'],
    work: ['In the works', at('wanted', 'build').length, () => at('wanted', 'build').map(mine), 'Nothing is being made. Choose an idea first.'],
    posted: ['Posted', at('posted').length, () => at('posted').map(video), 'No 3D Reel is on Instagram yet.'],
  };
  const now = tabs[tab] ? tab : tabs.you[1] ? 'you' : tabs.work[1] && !ideas.length ? 'work' : 'ideas', [, n, body, empty] = tabs[now];
  return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, '3D Reels'), h('p', {}, 'Choose topics by day, your computer makes them at night. Watch each one and tap Approve: it goes out at the next free time.'))),
    h('div', { class: 'list-page' }, pills('Which step', Object.entries(tabs).map(([k, [name, c]]) => [k, name, c]), now, k => { tab = k; render(); }, 'tabs'),
      now === 'ideas' ? h('div', { class: 'results' }, body()) : n ? h('div', { class: 'results' }, h('div', { class: 'reel-list' }, body())) : h('div', { class: 'empty' }, h('p', {}, empty)))];
}

/** Shows what a tap will do straight away */
export function predict3d(data, c) {
  const f = filmOf(data, c.name), idea = data.ideas.find(i => i.id === c.idea);
  if (c.do === '3d-ideas') data.state.d3 = { ...data.state.d3, ideas: true };
  if (c.do === '3d-pick' && idea) { data.films.push({ ...idea, name: idea.id, stage: 'wanted' }); tab = 'work'; }
  if (c.do === '3d-own') { data.films.push({ name: `new-${Date.now()}`, title: c.title, stage: 'wanted' }); tab = 'work'; }
  if (f && ['3d-change', '3d-voice', '3d-retry'].includes(c.do)) { f.stage = 'wanted'; delete f.problem; }
  if (f && c.do === '3d-ok') f.stage = 'build';
  if (f && c.do === '3d-drop') f.stage = 'dropped';
}
