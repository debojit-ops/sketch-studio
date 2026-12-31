// The "3D Reels" page: choose a topic, listen to the script, then watch the finished video. The steps are carried out by reels/machine.mjs.
import { h, button, confirm, dialog, icon, menu, pills } from './ui.js';
import { nightNews } from './nights.js';
import { isLive, progressOf, spell, usual } from './progress.js';

const filmOf = (data, name) => data.films.find(f => f.name === name);
export const is3d = (data, name) => !!filmOf(data, name);
/** Which step a film is at. The video's own state comes from the usual Reel cards. */
export const stepOf = (data, f) => { const r = data.reels.find(x => x.name === f.name); return r?.posted ? 'posted' : r?.video ? (r.check?.approved && !r.video.later ? 'going' : 'watch') : f.stage; };
export const openIdeas = data => data.ideas.filter(i => !is3d(data, i.id));
export const needsYou = data => data.films.filter(f => ['listen', 'watch'].includes(stepOf(data, f))).length;

export const openTopics = data => data.topics.filter(t => !data.films.some(f => f.from === t.id));

let tab = '', own = '';
// The AI also uses colour names that browsers do not know
const PAINT = { scarlet: '#ff2400', amber: '#ffbf00', steelgrey: '#71797e', brass: '#b5a642', copper: '#b87333', saffron: '#f4c430', ochre: '#cc7722', charcoal: '#36454f', mint: '#98ff98', lemon: '#fff44f', rust: '#b7410e', jutebrown: '#a67b5b', leafgreen: '#4c9a2a', tomatored: '#ff6347', neongreen: '#39ff14' };
const paint = c => { const k = c.toLowerCase().replace(/[^a-z]/g, ''); return PAINT[k] ?? (globalThis.CSS?.supports('color', k) ? k : '#999'); };
const look = w => w && h('p', { class: 'world' }, icon('site'), h('span', {}, [w.place, w.time, w.weather].filter(Boolean).join(', ')), (w.colours ?? []).slice(0, 3).map(c => h('i', { class: 'swatch', title: c, style: `background:${paint(c)}` })));
const minutes = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const removeFor = (ask, id, title, sure = true) => async () => { if (!sure || await confirm('Remove this?', `“${title}” is taken off the list for good.`, 'Remove', 'danger')) ask({ do: '3d-remove', id }); };
const removeButton = (...a) => button('Remove', removeFor(...a), { icon: 'bin', 'aria-label': `Remove: ${a[2]}` });

// The owner's own topic: their words first, and the worked-out version as soon as the AI has it
function topicCard(t, ask) {
  const name = t.title || t.say.slice(0, 60);
  const edit = async () => {
    const box = h('textarea', { rows: 6, id: 'topic-say', maxlength: 1500 }); box.value = t.say;
    const say = await dialog('Change your topic', close => h('div', { class: 'field' }, h('label', { for: 'topic-say' }, 'Change the words. The AI works it out again.'), box, h('footer', {}, button('Cancel', () => close()), button('Work it out again', () => close(box.value.trim()), { kind: 'main' }))), { wide: true });
    if (say) ask({ do: '3d-topic', id: t.id, say });
  };
  if (!t.ready) return h('article', { class: 'reel-card' }, h('p', {}, h('span', { class: `flag ${t.problem ? 'bad' : ''}` }, t.problem ? 'Did not work' : 'The AI is working on it')), h('p', { class: 'said' }, t.say), h('p', { class: 'hint' }, t.problem ? (t.tries >= 3 ? 'Tap Change and say it in other words.' : 'It is tried again within an hour.') : 'This takes a few minutes. You can leave this page.'),
    h('div', { class: 'acts pair' }, t.problem && button('Change', edit, { icon: 'create' }), removeButton(ask, t.id, name)));
  return h('article', { class: 'reel-card' }, h('div', { class: 'idea-top' }, h('h3', {}, t.title), h('span', { class: 'score', title: 'How likely people are to stop and share, out of 100' }, t.heat)), h('p', { class: 'question' }, t.question), look(t.world),
    h('div', {}, h('h4', {}, 'The story'), h('ol', { class: 'script3d' }, t.story.map(x => h('li', {}, x)))),
    h('details', {}, h('summary', {}, 'What we see, and your words'), h('dl', { class: 'made' }, h('dt', {}, 'What we see'), h('dd', {}, t.inside), h('dt', {}, 'What goes wrong'), h('dd', {}, t.villain), h('dt', {}, 'You wrote'), h('dd', {}, t.say))),
    h('div', { class: 'acts pair' }, button('Add to the making list', () => ask({ do: '3d-pick', idea: t.id }), { kind: 'main', icon: 'plus' }), removeButton(ask, t.id, name), button('Change', edit, { icon: 'create' })));
}

function ideaCard(i, ask) {
  return h('article', { class: 'reel-card' }, h('div', { class: 'idea-top' }, h('h3', {}, i.title), h('span', { class: 'score', title: 'How likely people are to stop and share, out of 100' }, i.heat)),
    h('p', { class: 'question' }, i.question), h('p', { class: 'state' }, i.why), look(i.world),
    h('details', {}, h('summary', {}, 'What happens inside'), h('dl', { class: 'made' }, h('dt', {}, 'What goes wrong'), h('dd', {}, i.villain), h('dt', {}, 'What we see'), h('dd', {}, i.inside), i.source && [h('dt', {}, 'Source'), h('dd', {}, i.source)])),
    h('div', { class: 'acts pair' }, button('Make this Reel', () => ask({ do: '3d-pick', idea: i.id }), { kind: 'main', icon: 'plus' }), removeButton(ask, i.id, i.title, false)));
}

// How far this Reel is. Filled in place every few seconds, so an open script or a playing voice is never interrupted.
// Their own choice (Start now, Pause) goes before what the computer reports
const kindOf = (f, p) => (f?.paused ? (p?.kind === 'making' ? 'stopping' : 'held') : p?.kind === 'making' ? 'making' : f?.now ? 'soon' : p?.kind ?? 'none');
function fillProgress(box, data) {
  const f = filmOf(data, box.dataset.film), p = progressOf(data.progress, box.dataset.film), kind = kindOf(f, p), mine = ['held', 'soon'].includes(kind), whole = spell(Math.round(usual(data.progress, f?.stage === 'build' ? 3 : 0))), bar = box.querySelector('.bar3d'), [big, left, small] = box.querySelectorAll('b, .left3d, small'), about = p && spell(p.left);
  box.dataset.kind = kind; bar.hidden = !p || p.kind === 'next' || mine; big.hidden = bar.hidden;
  if (p) { bar.setAttribute('aria-valuenow', p.percent); bar.setAttribute('aria-valuetext', `${p.percent} percent, about ${about} left`); bar.firstChild.style.width = `${p.percent}%`; big.textContent = `${p.percent}%`; }
  left.textContent = kind === 'held' ? `About ${p?.kind === 'paused' ? about : whole} of work left` : !p || kind === 'soon' ? `About ${whole} of work` : p.kind === 'next' ? `Ready in about ${about}` : p.kind === 'paused' ? `Paused, about ${about} of work left` : `About ${about} left`;
  small.textContent = kind === 'held' ? 'It waits until you tap Resume or Start now.'
    : kind === 'stopping' ? (p.step < 4 ? 'It stops when the script and voice are ready, so no work is lost.' : p.step === 4 ? 'It stops within about a minute. What is finished is kept.' : 'It is almost finished, so it is completed. Then it waits for you under Needs you.')
    : kind === 'soon' ? (isLive(data.progress) ? 'It is next, after the Reel that is being made now.' : 'It starts within half an hour, if your computer is on and plugged in.')
    : !p ? 'It starts by itself when its turn comes and your computer is on.' : p.kind === 'next' ? `${p.what}. It starts when the one before is done.` : p.kind === 'paused' ? `Stopped at: ${lower(p.what)}. It goes on when your computer is on and plugged in.` : `Step ${p.step} of 6: ${lower(p.what)}${p.slow ? '. This step is taking longer than usual' : ''}.`;
}
const progressBox = (f, data) => { const box = h('div', { class: 'made3d', 'data-film': f.name }, h('p', {}, h('b', {}), h('span', { class: 'left3d' })), h('div', { class: 'bar3d', role: 'progressbar', 'aria-label': `How far: ${f.title}`, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', {})), h('small', {})); fillProgress(box, data); return box; };
export const showProgress = data => { for (const box of document.querySelectorAll('.made3d')) { const was = box.dataset.kind; fillProgress(box, data); if (was !== box.dataset.kind) { const f = box.closest('.reel-card')?.querySelector('.flag'); if (f && FLAGS[box.dataset.kind]) f.textContent = FLAGS[box.dataset.kind]; } } };
const lower = s => s[0].toLowerCase() + s.slice(1); // keeps 3D as it is
const FLAGS = { making: 'Being made now', paused: 'Stopped halfway', next: 'Next', held: 'Paused', stopping: 'Pausing', soon: 'Starts next' };
const today = t => new Date(Date.parse(t) + 5.5 * 3600_000).toISOString().slice(0, 10);
/** Being made first, then in the order in which they are made */
const byTurn = data => (a, b) => { const p = data.progress, turn = f => (p?.name === f.name && isLive(p) ? -2 : f.paused ? 999 : f.now ? -1 : p?.name === f.name ? 0 : isLive(p) && p.queue?.includes(f.name) ? p.queue.indexOf(f.name) : 99 + (f.stage === 'build' ? 0 : 1)); return turn(a) - turn(b) || String(a.chosen ?? '').localeCompare(String(b.chosen ?? '')); };

function filmCard(f, r, ask, ago, data) {
  const step = f.stage, story = r?.story, open = r?.check?.open ?? [];
  const change = async () => {
    const box = h('textarea', { rows: 4, id: 'say3d', maxlength: 1000 });
    const say = await dialog('What should change?', close => h('div', { class: 'field' }, h('label', { for: 'say3d' }, 'Say it in your own words. The script is rewritten, checked and recorded again.'), box, h('footer', {}, button('Cancel', () => close()), button('Change it', () => close(box.value.trim()), { kind: 'main' }))));
    if (say) ask({ do: '3d-change', name: f.name, say });
  };
  const ok = async () => { if (!open.length || await confirm('Approve it with open notes?', `The fact check left ${open.length} ${open.length === 1 ? 'note' : 'notes'}, listed on the card.`, 'Approve anyway')) ask({ do: '3d-ok', name: f.name }); };
  const flag = { wanted: f.problem ? ['bad', 'Stopped'] : ['', 'Waiting for your computer'], listen: ['late', 'Listen and decide'], build: ['next', 'Building the 3D scenes'] }[step], far = step !== 'listen' && progressOf(data.progress, f.name), kind = step === 'listen' ? 'none' : kindOf(f, far), chosen = f.paused || f.now; if (FLAGS[kind]) flag.splice(0, 2, ['making', 'soon'].includes(kind) ? 'next' : '', FLAGS[kind]);
  const start = async () => {
    const most = data.settings.machine?.per_night ?? 0, made = data.films.map(x => data.reels.find(y => y.name === x.name)).map(x => x?.video?.created ?? x?.posted?.created).filter(t => t && today(t) === today(new Date().toISOString())).length;
    if (made < most || await confirm('Make one more today?', `Today's ${most} Reels are already made. This one is extra, and uses more of your Claude plan.`, 'Start now')) ask({ do: '3d-now', name: f.name });
  };
  return h('article', { class: 'reel-card' }, h('h3', {}, f.title), h('p', {}, h('span', { class: `flag ${flag[0]}` }, flag[1]), f.length && step !== 'wanted' && h('span', { class: 'state' }, minutes(f.length))), look(f.world),
    step !== 'listen' && !(step === 'wanted' && f.problem && !far && !chosen) && progressBox(f, data),
    step === 'wanted' && !chosen && (!far || f.problem) && h('p', { class: 'hint' }, f.problem ? `${f.problem} ${f.nights >= 3 ? 'It was tried on three days. Tap Start now to try it again, or remove it.' : 'It is tried again by itself.'}` : 'Your computer makes it when it is on and plugged in: script, fact check, voice and 3D film. The finished video appears here for you to watch.'),
    step === 'build' && !chosen && (!far || f.problem) && h('p', { class: 'hint' }, f.problem ? `Last try: ${f.problem}` : 'Script and voice are ready. Your computer builds the 3D scenes when it is on and plugged in. The finished video appears here for you to watch.'),
    step !== 'wanted' && f.voice && h('audio', { controls: true, preload: 'none', src: f.voice.sound }),
    story && step !== 'wanted' && h('details', { open: step === 'listen' }, h('summary', {}, 'The script'), h('ol', { class: 'script3d' }, story.scenes.map(s => h('li', {}, h('p', {}, s.say), s.see && h('small', {}, s.see))))),
    story && step !== 'wanted' && h('details', {}, h('summary', {}, 'The caption'), h('p', { class: 'caption-text' }, story.caption)),
    open.length > 0 && step !== 'wanted' && h('details', { open: step === 'listen' }, h('summary', {}, `Notes from the fact check (${open.length})`), h('ul', { class: 'notes3d' }, open.map(o => h('li', {}, h('p', {}, o.problem), o.fix && h('small', {}, `Suggested: ${o.fix}`))))),
    h('div', { class: 'acts' }, step === 'listen' && [button('Approve', ok, { kind: 'main', icon: 'check' }), button('Ask for a change', change), menu(`More for ${f.title}`, [['Record the voice again', () => ask({ do: '3d-voice', name: f.name })]])],
      step !== 'listen' && [button('Start now', start, { kind: 'main', icon: 'play', disabled: ['making', 'soon'].includes(kind) }), f.paused ? button('Resume', () => ask({ do: '3d-resume', name: f.name }), { icon: 'resume' }) : button('Pause', () => ask({ do: '3d-pause', name: f.name }), { icon: 'pause' })], removeButton(ask, f.name, f.title)));
}

// Says when the computer is at work, and when it has not worked for long: otherwise "Waiting for your computer" would look normal
function nightNote(data) {
  const n = nightNews(data.nights, data.settings.machine, Date.now(), data.films.some(f => f.stage !== 'listen' && !data.reels.some(r => r.name === f.name)), Date.parse(data.progress?.beat) || 0); if (!n) return null;
  const say = o => new Date(n.at).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', ...o }), time = say({ hour: 'numeric', minute: '2-digit', hour12: true }), day = say({ day: 'numeric', month: 'long' });
  if (n.say) return h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, h('strong', {}, 'No Reels can be made now. '), `${n.say} Your computer saw this at ${time} and looks again every half hour.`));
  if (n.kind === 'working') return h('div', { class: 'banner' }, icon('site'), h('p', {}, h('strong', {}, 'Your computer is making Reels now. '), `It started at ${time}. If you switch it off, the work goes on when it is on again.`));
  return h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, h('strong', {}, n.kind === 'missed' ? `No Reels were made since ${day}. ` : `The work that started on ${day} at ${time} is not finished. `),
    n.kind === 'missed' ? 'Your computer was probably off, asleep or not plugged in. The work starts by itself within half an hour when it is on, signed in and plugged in.' : 'It goes on by itself when your computer is on and plugged in.'));
}

export function machinePage({ data, ask, ago, videoCard, render }) {
  const reel = f => data.reels.find(r => r.name === f.name), at = (...steps) => data.films.filter(f => steps.includes(stepOf(data, f))), ideas = openIdeas(data), looking = !!data.state.d3?.ideas || /ideas/.test(data.state.d3?.key ?? '') && Date.now() - Date.parse(data.state.d3.sent) < 25 * 60_000 && !(Date.parse(data.found ?? 0) > Date.parse(data.state.d3.sent));
  const mine = f => filmCard(f, reel(f), ask, ago, data), video = f => videoCard(reel(f));
  const mineOwn = openTopics(data), auto = data.settings.machine?.auto_post === true;
  const box = h('textarea', { id: 'own3d', rows: 5, maxlength: 1500, 'aria-describedby': 'own3d-hint', placeholder: 'Example: train ka horn itna loud kyu hota hai, andar kya hai, hawa se bajta hai kya', oninput: e => { own = e.target.value; go.disabled = own.trim().length < 5; } }); box.value = own;
  const go = button('Add my topic', () => { const say = own.trim(); own = ''; ask({ do: '3d-topic', say }); }, { kind: 'main', icon: 'plus', disabled: own.trim().length < 5 });
  const tabs = {
    ideas: ['Ideas', ideas.length, () => [h('div', { class: 'row3d' }, h('p', { class: 'hint' }, looking ? 'Looking for new ideas. This takes a few minutes.' : ideas.length ? `Found ${ago(data.found)}. The number is how likely people are to stop and share, out of 100.` : 'No ideas yet.'), button('Find new ideas', () => ask({ do: '3d-ideas' }), { disabled: looking })),
      h('div', { class: 'reel-list' }, ideas.map(i => ideaCard(i, ask)))]],
    mine: ['My topics', mineOwn.length, () => [h('div', { class: 'composer' }, h('div', { class: 'field' }, h('label', { for: 'own3d' }, 'Your topic, in your own words'), box, h('p', { class: 'hint', id: 'own3d-hint' }, 'Hindi, English or a mix, mistakes are fine. The AI writes the main line and the story. One topic at a time.')), go),
      mineOwn.length ? h('div', { class: 'reel-list' }, [...mineOwn].sort((a, b) => b.at.localeCompare(a.at)).map(t => topicCard(t, ask))) : h('p', { class: 'hint' }, 'Your topics appear here.')]],
    you: ['Needs you', at('listen', 'watch').length, () => [...at('watch').map(video), ...at('listen').map(mine)], 'Nothing is waiting for you.'],
    work: ['In the works', at('wanted', 'build').length, () => at('wanted', 'build').sort(byTurn(data)).map(mine), 'Nothing is being made. Choose an idea first.'],
    going: ['Going out', at('going').length, () => at('going').map(video), 'No Reel is ready to go out yet.'],
    posted: ['Posted', at('posted').length, () => at('posted').map(video), 'No 3D Reel is on Instagram yet.'],
  };
  const now = tabs[tab] ? tab : tabs.you[1] ? 'you' : tabs.work[1] && !ideas.length ? 'work' : 'ideas', [, n, body, empty] = tabs[now];
  return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, '3D Reels'), h('p', {}, auto ? 'Your computer makes them whenever it is on and plugged in. A Reel that passes every check goes out by itself at the next free time. The others wait under Needs you.' : 'Your computer makes them whenever it is on and plugged in. Watch each one and tap Approve: it goes out at the next free time.')),
      h('label', { class: 'auto3d' }, h('input', { type: 'checkbox', role: 'switch', checked: auto, onchange: e => ask({ do: '3d-auto', on: e.target.checked }) }), 'Approve by itself')),
    nightNote(data),
    h('div', { class: 'list-page' }, pills('Which step', Object.entries(tabs).map(([k, [name, c]]) => [k, name, c]), now, k => { tab = k; render(); }, 'tabs'),
      ['ideas', 'mine'].includes(now) ? h('div', { class: 'results' }, body()) : n ? h('div', { class: 'results' }, h('div', { class: 'reel-list' }, body())) : h('div', { class: 'empty' }, h('p', {}, empty)))];
}

/** Shows what a tap will do straight away */
export function predict3d(data, c) {
  const f = filmOf(data, c.name), idea = data.ideas.find(i => i.id === c.idea);
  if (c.do === '3d-ideas') data.state.d3 = { ...data.state.d3, ideas: true };
  if (c.do === '3d-pick' && idea) { data.films.push({ ...idea, name: idea.id, stage: 'wanted' }); tab = 'work'; }
  const topic = data.topics.find(t => t.id === c.idea);
  if (c.do === '3d-pick' && topic) { data.films.push({ ...topic, name: `new-${topic.id}`, from: topic.id, stage: 'wanted' }); tab = 'work'; }
  if (c.do === '3d-topic') { data.topics = [...data.topics.filter(t => t.id !== c.id), { id: c.id ?? `new-${Date.now()}`, say: c.say, at: new Date().toISOString() }]; tab = 'mine'; }
  if (c.do === '3d-auto' && data.settings.machine) data.settings.machine.auto_post = c.on;
  if (c.do === '3d-remove') { data.ideas = data.ideas.filter(i => i.id !== c.id); data.topics = data.topics.filter(t => t.id !== c.id); data.films = data.films.filter(x => x.name !== c.id); data.state.reels = (data.state.reels ?? []).filter(x => x.name !== c.id); }
  if (f && ['3d-change', '3d-voice', '3d-retry'].includes(c.do)) { f.stage = 'wanted'; delete f.problem; }
  if (f && c.do === '3d-pause') Object.assign(f, { paused: true, now: '' });
  if (f && c.do === '3d-resume') f.paused = false;
  if (f && c.do === '3d-now') { Object.assign(f, { paused: false, now: new Date().toISOString() }); delete f.problem; }
  if (f && c.do === '3d-ok') f.stage = 'build';
}
