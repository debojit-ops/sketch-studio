import { OWNER, REPO, KeyError, checkUsage, openFile, loadWebsite, sendWebsite, getKey, keyLink, load, loadState, send, setKey, startWebsite, websiteRun, working, SITE_REPO } from './github.js';
import { h, button, iconButton, icon, menu, dialog, confirm, toast, slide, pills, longList } from './ui.js';
import { editor } from './editor.js';
import { addDays, clock, minutesTo, seriesFor, timedReels, timesFor, needsOk, weekday } from './lib/schedule.js';
import { isRepeat } from './lib/topics.js';
import { predict } from './predict.js';
import { THEMES, dashboard } from './dashboard.js';
import { short } from './charts.js';
import { popularCard, popularList } from './popular.js';
import { keepPacked } from './pack.js';
import { countNotes, sortNotes } from './notes.js';
import { is3d, machinePage, needsYou, showProgress } from './machine.js';
import { websiteScreens } from './website.js';
import { usageCard } from './usage.js';

const app = document.getElementById('app');
const AREAS = { posts: ['', { today: 'Today', machine: '3D Reels', create: 'Create', calendar: 'Calendar', library: 'Library', reels: 'Old Reels' }], results: ['Results', { dashboard: 'Dashboard' }], website: ['Website', { site: 'Overview', lessons: 'Lessons', topics: 'Topics' }], setup: ['', { settings: 'Settings' }] };
const TABS = ['today', 'machine', 'calendar', 'library'];
const VIEWS = Object.assign({}, ...Object.values(AREAS).map(a => a[1]));
let web = null, webBusy = false, webAt = 0;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], LEVELS = { easy: 'Easy', medium: 'Medium', deep: 'Deep' };
const HOURS = Array.from({ length: 18 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);
let data, run = { busy: false }, sending = [], raw = '', timer, week = 0, shelf = 'queue', search = '', draftTopics = '', form = null, allNews = false, only = '', order = 'plan', reelTab = '', ideaKind = '', dayAt = 0;

const conf = () => data.settings.schedule, now = () => clock(new Date(), conf().timezone);
const series = id => data.settings.series.find(s => s.id === id) ?? { name: id, theme: 'blue' };
const post = id => data.queue.find(p => p.id === id) ?? data.posted.find(p => p.id === id) ?? data.skipped.find(p => p.id === id);
const lookOf = (e, p = e.post) => ({ ...p, id: e.topic, series: series(e.series).name, theme: series(e.series).theme, handle: data.settings.instagram.username, website: data.settings.instagram.website, ...(e.fixed && { pictures: e.images }) });
const hour = t => { const n = parseInt(t); return `${n % 12 || 12}${t.endsWith(':00') ? '' : t.slice(2)} ${n < 12 ? 'am' : 'pm'}`; };
const dayName = d => (d === now().day ? 'Today' : d === addDays(now().day, 1) ? 'Tomorrow' : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const go = path => { location.hash = path; };

const reelOf = name => (data.reels ?? []).find(r => r.name === name), reelName = name => { const r = reelOf(name); return r ? clean(r.video?.topic ?? r.story.topic ?? r.story.title) : 'Reel'; };
const timeOf = name => timedReels(data.state).find(r => r.name === name), makingNow = key => (data.state.making ?? []).some(m => m.key === key || m.name === key);
const soon = n => clock(new Date(Date.now() + n * 60_000), conf().timezone);
const span = m => (m < 60 ? many(m, 'minute') : m < 1440 ? `${many(Math.floor(m / 60), 'hour')}${m % 60 ? ` ${m % 60} min` : ''}` : many(Math.round(m / 1440), 'day'));

// Everything planned for a day, earliest first
function planned(day) {
  const listed = (data.state.days[day]?.posts ?? []).filter(p => p.state !== 'skipped').map(p => ({ ...p, needsOk: data.state.days[day].needsOk && !p.ok && p.state === 'waiting' }));
  const pins = data.state.pinned.filter(p => p.day === day).map(p => ({ ...p, topic: post(p.id)?.topic, state: 'waiting', ok: true }));
  // A Reel with a time of its own. If that is also a Reel time, it takes that place; otherwise it is extra.
  for (const r of timedReels(data.state).filter(r => r.day === day)) {
    const slot = listed.find(p => p.kind === 'reel' && p.state === 'waiting' && p.time === r.time), mine = { reel: r.name, topic: reelName(r.name), timed: true };
    if (slot) Object.assign(slot, mine); else pins.push({ kind: 'reel', time: r.time, state: 'waiting', ok: true, extra: true, ...mine });
  }
  return [...listed, ...pins].filter(p => p.kind === 'reel' || post(p.id)).sort((a, b) => a.time.localeCompare(b.time));
}
const slotOf = id => { for (let i = 0; i <= 60; i++) { const day = addDays(now().day, i), p = planned(day).find(x => x.id === id && x.state === 'waiting'); if (p) return { day, ...p }; } return null; };
const freePosts = () => data.queue.filter(p => !slotOf(p.id) && !data.state.now.includes(p.id));

// ---- talking to GitHub ----
function fail(e) {
  if (e instanceof KeyError) { setKey(null); login(e.message); } else toast(e.message, false);
}
const LOCAL = location.hostname === 'localhost';

// Fetches the real data, then puts back anything that is still on its way to GitHub.
async function refresh(step) {
  const before = data, [fresh, busy] = await Promise.all([load(step), working().catch(() => run)]);
  raw = fresh.stamp;
  fresh.state.orders = fresh.state.orders.filter(o => !fresh.finished.includes(o.key));
  for (const s of sending) if (!s.id || s.id > fresh.state.seen) for (const c of s.list) predict(fresh, c, clock(new Date(), fresh.settings.schedule.timezone).day);
  data = fresh; run = busy;
  for (const id of before?.state.now ?? []) {
    const p = data.posted.find(x => x.id === id);
    if (p && !data.state.now.includes(id)) toast(`${p.topic} is live on Instagram.`, true, p.link, 'Open it');
  }
  // A finished job is first in jobs/ and soon after only in the activity list, so look at both. A retry keeps its key and adds an "r".
  for (const o of before?.state.orders ?? []) {
    if (!o.key || data.state.orders.some(x => x.key?.startsWith(o.key))) continue;
    const bad = (data.state.activity ?? []).find(a => !a.ok && a.text.includes(o.title) && !before.state.activity?.some(b => b.at === a.at && b.text === a.text));
    toast(bad ? bad.text : `The writer finished "${o.title}".`, !bad);
  }
}

// Shows the result of these commands at once, sends them, and checks that GitHub carried them out. True if all of them worked.
async function ask(commands) {
  const job = { list: [commands].flat(), id: 0 }, before = data.state.activity;
  sending.push(job);
  for (const c of job.list) predict(data, structuredClone(c), now().day);
  render();
  const done = () => { sending = sending.filter(x => x !== job); };
  try {
    job.id = await send(job.list);
    poke();
    for (const until = Date.now() + 5 * 60_000; Date.now() < until;) {
      await new Promise(r => setTimeout(r, LOCAL ? 300 : 2500));
      const [{ state }, busy] = await Promise.all([loadState(), working().catch(() => run)]);
      run = busy; status();
      if (state.seen >= job.id) {
        const bad = (state.activity ?? []).filter(a => !a.ok && !before.some(b => b.at === a.at && b.text === a.text));
        done(); await refresh();
        bad.forEach(b => toast(b.text, false));
        return !bad.length;
      }
      if (run.off && !run.busy) { toast('Your request is saved, but the schedule is switched off on GitHub. Set AUTOPOST to "on" in the repository variables and it will be carried out.', false, `https://github.com/${OWNER}/${REPO}/settings/variables/actions`); return false; }
    }
    toast('GitHub is taking longer than usual. Your request is saved and will be carried out.', false, run.url);
    return false;
  } catch (e) { done(); await refresh().catch(() => {}); fail(e); return false; } finally { done(); if (data && getKey() && !handsFull()) render(); else { stale = true; status(); } poke(); }
}

keepPacked(document.body);
setInterval(() => { if (data && !document.hidden) showProgress(data); }, 10_000); // the minutes count down between two looks at GitHub

// Keeps the page up to date: often while something is happening, rarely otherwise.
async function watch() {
  clearTimeout(timer);
  if (getKey() && data && !document.hidden && !sending.length) {
    try {
      const was = run, [tick, busy] = await Promise.all([loadState(), working()]);
      run = busy;
      data.progress = tick.progress; showProgress(data);
      if (tick.stamp !== raw) { await refresh(); stale = true; }
      if ((stale || was.busy !== run.busy || was.step !== run.step) && !editing()) render();
      status();
    } catch (e) { if (e instanceof KeyError) return fail(e); }
  }
  poke();
}
function poke() { clearTimeout(timer); timer = setTimeout(watch, LOCAL ? 500 : data?.state.now.length ? 3000 : run.busy || data?.state.orders.length ? 7000 : 45000); }
const typing = () => app.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
// Redrawing the page now would interrupt the person: a half-typed word, an open menu, or a post being dragged
let dragging = false, stale = false;
for (const e of ['pointerdown', 'dragstart']) addEventListener(e, () => { dragging = true; }, true); // a press may become a drag
for (const e of ['pointerup', 'dragend', 'drop']) addEventListener(e, () => { dragging = false; }, true);
const handsFull = () => dragging || typing() || !!document.querySelector('dialog[open], :popover-open') || [...document.querySelectorAll('audio')].some(a => !a.paused);
const editing = () => location.hash.startsWith('#edit/') || handsFull();

// ---- actions ----
async function postNow(id) {
  const e = post(id);
  const yes = await dialog('Post this now?', close => h('div', {},
    h('p', {}, 'This goes live on ', h('strong', {}, `@${data.settings.instagram.username}`), ' in under a minute. Deleting it later has to be done in Instagram.'),
    (e.unchecked || e.concerns?.length) && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, e.concerns?.length ? `It has a fact problem: ${e.concerns[0]}` : 'You changed it, and its facts have not been checked again.')),
    h('div', { class: 'reel', tabindex: 0, 'aria-label': 'All slides' }, e.post.slides.map((_, i) => slide(lookOf(e), i))),
    h('p', { class: 'caption-text' }, e.caption),
    h('footer', {}, button('Cancel', () => close()), button('Post now', () => close(true), { kind: 'main', icon: 'send' }))), { wide: true });
  if (yes && !data.state.now.includes(id)) { ask({ do: 'now', id }); go('today'); }
}

// Asks when something should go out: in some minutes, or at any minute of a day. first = { day, time } to start from. self tells its own place apart from the others.
const pickTime = (title, what, { first, self = () => false, save: label = 'Schedule', note } = {}) => dialog(title, close => {
  let ahead = first ? null : 30; // minutes from now, while a "from now" choice is active
  const date = h('input', { type: 'date', id: 'when-day', min: now().day, max: addDays(now().day, 60), onchange: () => { ahead = null; show(); } }), time = h('input', { type: 'time', id: 'when-time', onchange: () => { ahead = null; show(); } });
  const minutes = h('input', { type: 'number', id: 'when-in', min: 1, max: 1440, step: 1, inputmode: 'numeric', oninput: () => { ahead = Math.round(+minutes.value) || null; if (ahead) show(true); } });
  const chips = [10, 20, 30, 50, 60, 120].map(n => h('button', { type: 'button', onclick: () => { ahead = n; show(); } }, n < 60 ? `${n} min` : many(n / 60, 'hour')));
  const says = h('p', { class: 'goes', role: 'status' }), warn = h('p', { class: 'hint' }), save = button(label, () => { const at = chosen(); close({ day: at.day, time: at.time }); }, { kind: 'main' });
  const chosen = () => (ahead ? soon(ahead) : { day: date.value, time: time.value });
  const show = typed => {
    if (ahead) { const at = chosen(); date.value = at.day; time.value = at.time; } if (!typed) minutes.value = ahead ?? '';
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String([10, 20, 30, 50, 60, 120][i] === ahead)));
    const at = chosen(), left = at.day && at.time ? minutesTo(now(), at) : 0, ok = left > 0 && left <= 60 * 1440; save.disabled = !ok;
    says.textContent = ok ? `Goes out ${dayName(at.day).replace(/^To/, 'to')} at ${hour(at.time)}, in ${span(left)}.` : at.day && at.time ? 'That time has passed. Choose a later one.' : 'Choose a day and a time.';
    const near = ok && planned(at.day).filter(p => p.state === 'waiting' && !self(p)).map(p => ({ p, gap: Math.abs(minutesTo(at, { day: at.day, time: p.time })) })).sort((x, y) => x.gap - y.gap)[0];
    warn.textContent = near && near.gap < 45 ? `${near.p.kind === 'reel' ? (near.p.reel ? near.p.topic : 'A Reel') : post(near.p.id).topic} is planned for ${hour(near.p.time)}, only ${many(near.gap, 'minute')} away. Leaving an hour is safer, so Instagram does not see a burst.` : 'India time. It is usually up within 5 minutes of the time you choose.';
  };
  if (first) { date.value = first.day; time.value = first.time; } show();
  return h('div', {}, h('p', {}, what), note && h('p', { class: 'hint' }, note),
    h('fieldset', {}, h('legend', {}, 'From now'), h('div', { class: 'pills quick' }, chips), h('div', { class: 'in-minutes' }, h('label', { for: 'when-in' }, 'Or in'), minutes, h('span', {}, 'minutes'))),
    h('fieldset', {}, h('legend', {}, 'At a set time'), h('div', { class: 'pair' }, h('div', { class: 'field' }, h('label', { for: 'when-day' }, 'Day'), date), h('div', { class: 'field' }, h('label', { for: 'when-time' }, 'Time'), time))),
    says, warn, h('footer', {}, button('Cancel', () => close()), save));
});

async function chooseTime(id, day) {
  const slot = slotOf(id), usual = d => { const used = planned(d).map(p => p.time); return timesFor(data.state, d, conf()).find(t => !used.includes(t) && !(conf().reel_times ?? []).includes(t) && (d > now().day || t > now().time)); };
  const first = day && day !== now().day ? { day, time: usual(day) ?? '12:00' } : slot ? { day: slot.day, time: slot.time } : undefined;
  const got = await pickTime(slot ? 'Move this post' : 'Schedule this post', post(id).topic, { first, self: p => p.id === id });
  if (got) ask({ do: 'schedule', id, ...got });
}

// ---- Reels at a time of their own ----
const openProblems = r => [r.check?.open.length && `The fact check left notes: ${countNotes(sortNotes(r.check.open))}. They are listed on the card.`, r.video?.hold && `Check the video: ${r.video.hold}.`].filter(Boolean).join(' ');
const timeReel = (r, at) => ask([['held', 'ask'].includes(stageOf(r)) && { do: 'reel-approve', name: r.name }, { do: 'reel-time', name: r.name, ...at }].filter(Boolean));
async function chooseReelTime(r) {
  const own = timeOf(r.name), why = openProblems(r);
  const got = await pickTime(own ? 'Change the time' : 'Schedule this Reel', reelName(r.name), { first: own && { day: own.day, time: own.time }, self: p => p.reel === r.name, note: why && `${why} If you schedule it, it goes out as it is.` });
  if (got) timeReel(r, got);
}
const untimeReel = r => ask({ do: 'reel-untime', name: r.name });
// Which Reel goes out at one of the usual Reel times
async function chooseReelFor(day, time) {
  const list = data.reels.filter(r => stageOf(r) === 'ready' && !goingOut(r.name)).sort((x, y) => !!timeOf(x.name) - !!timeOf(y.name) || (y.video.created ?? '').localeCompare(x.video.created ?? ''));
  const r = await dialog(`Reel for ${dayName(day).replace(/^To/, 'to')}, ${hour(time)}`, close => h('div', {}, list.length ? h('ul', { class: 'pick-reel' }, list.map(r => { const own = timeOf(r.name), pic = h('img', { alt: '' }); reelFile(r, 'cover', 'image/jpeg').then(u => { pic.src = u; }, () => {});
    return h('li', {}, h('button', { type: 'button', onclick: () => close(r) }, pic, h('span', {}, h('strong', {}, reelName(r.name)), h('small', {}, own ? `Now set for ${dayName(own.day)}, ${hour(own.time)}` : inLibrary(r) ? 'From the Library' : 'Would go out by itself')))); })) : h('p', {}, 'No Reel is ready yet.')));
  if (r) timeReel(r, { day, time });
}
// Tonight with the others, or straight away
const makeWhen = (title, text, { night = false } = {}) => dialog(title, close => h('div', {}, h('p', {}, text),
  h('div', { class: 'choices' }, h('button', { type: 'button', onclick: () => close('night') }, icon('calendar'), h('span', {}, h('strong', {}, 'Make it tonight'), h('small', {}, 'With the others, after 10 pm. You can cancel until then.'))),
    h('button', { type: 'button', disabled: night, onclick: () => close('now') }, icon('play'), h('span', {}, h('strong', {}, 'Make it right now'), h('small', {}, night ? 'The night\'s work is already running, so it is made with that.' : 'Usually ready within an hour. Uses some of this month\'s free GitHub minutes.')))),
  h('footer', {}, button('Cancel', () => close()))));

async function swap(slot) {
  const got = await dialog('Swap for another post', close => {
    const list = freePosts();
    return h('div', {}, list.length ? h('div', { class: 'grid small' }, list.map(p => h('button', { type: 'button', class: 'cover pickable', onclick: () => close(p.id) }, slide(lookOf(p), 0), h('span', { class: 'name' }, p.topic)))) : h('p', {}, 'No other posts are ready. Write some in Create first.'));
  }, { wide: true });
  if (got) ask([{ do: 'unplan', id: slot.id }, { do: 'schedule', id: got, day: slot.day, time: slot.time }]);
}
const skip = async id => { if (await confirm('Skip this post?', `"${post(id).topic}" will not go out. You can bring it back from the Library.`, 'Skip post')) ask({ do: 'skip', id }); };

const moreFor = (p, first = []) => {
  if (data.state.now.includes(p.id)) return null;
  const slot = slotOf(p.id), later = slot && (slot.day > now().day || slot.time > now().time);
  return menu(`More for ${p.topic}`, [
    ...first,
    [slot ? 'Move to another time' : 'Schedule', () => chooseTime(p.id)],
    later && ['Swap for another post', () => swap(slot)],
    slot && ['Take off the calendar', () => ask({ do: 'unplan', id: p.id })],
    p.images && ['Download pictures and caption', () => pictures(p)],
    ['Skip this post', () => skip(p.id), 'danger'],
  ]);
};
// For posting by hand when Instagram's connection is down. The files are fetched first, because a phone only opens its share sheet straight after a tap.
const pictures = p => dialog('Download this post', () => {
  let files;
  const save = button('Getting the pictures', async () => {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) return navigator.share({ files }).catch(() => {});
    for (const f of files) { const a = h('a', { href: URL.createObjectURL(f), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); await new Promise(r => setTimeout(r, 250)); }
  }, { kind: 'main', icon: 'down', disabled: true });
  const say = t => { save.querySelector('span').textContent = t; };
  Promise.all(p.images.map(async (u, i) => { const r = await fetch(u); if (!r.ok) throw new Error(); return new File([await r.blob()], `${p.id}-${i + 1}.jpg`, { type: 'image/jpeg' }); }))
    .then(f => { files = f; save.disabled = false; say(`Save ${many(f.length, 'picture')}`); }, () => say('The pictures could not be loaded'));
  return h('div', {}, h('p', {}, 'To post by hand: save the pictures, copy the caption, then make a new post in the Instagram app and add the pictures in order.'),
    h('div', { class: 'reel', tabindex: 0, 'aria-label': 'All slides' }, p.images.map((u, i) => h('img', { src: u, alt: `Slide ${i + 1}`, loading: 'lazy' }))), h('p', { class: 'caption-text' }, p.caption),
    h('footer', {}, button('Copy caption', () => navigator.clipboard.writeText(p.caption).then(() => toast('Caption copied.'), () => toast('Select the caption and copy it.', false))), save));
}, { wide: true });

// ---- the fallback button ----
const late = () => planned(now().day).filter(p => !p.extra).filter((p, i, l) => !l.slice(0, i + 1).some(q => q.kind === 'reel' && q.state === 'waiting') && p.state === 'waiting' && !p.needsOk && p.time <= now().time && !data.state.now.includes(p.id));
async function catchUp() {
  const list = late();
  const yes = await dialog('Catch up now?', close => h('div', {},
    h('p', {}, h('strong', {}, 'Instagram: '), list.length ? `${many(list.length, 'late post')} will go out now${list.length > 1 ? ', about 2 minutes apart so it does not look like spam' : ''}.` : 'nothing is late.'),
    list.length > 0 && h('ul', { class: 'jobs' }, list.map(p => h('li', {}, h('p', {}, p.topic), h('span', { class: 'state' }, hour(p.time))))),
    h('p', {}, h('strong', {}, 'Website: '), 'finished lessons that are not live yet get published, and a new one is written if it is due.'),
    h('p', { class: 'hint' }, 'Posts planned for later keep their time.'),
    h('footer', {}, button('Cancel', () => close()), button('Catch up now', () => close(true), { kind: 'main', icon: 'send' }))));
  if (!yes) return;
  if (list.length) ask({ do: 'catchup', ids: list.map(p => p.id) });
  try { await startWebsite(); } catch (e) { return e instanceof KeyError ? siteKeyHelp() : toast(e.message, false); }
  toast('The website is updating. This takes about 2 minutes.');
  const from = Date.now() - 60_000;
  for (const until = Date.now() + 15 * 60_000; Date.now() < until;) {
    await new Promise(r => setTimeout(r, LOCAL ? 500 : 10_000));
    const r = await websiteRun(from).catch(() => null);
    if (r?.status === 'completed') return r.conclusion === 'success' ? toast('The website is up to date.', true, `https://${data.settings.instagram.website}`, 'Open it') : toast('The website could not be updated.', false, r.html_url);
  }
}
const siteKeyHelp = () => dialog('One more permission', close => h('div', {}, h('p', {}, 'Your key can\'t start the website yet. You only do this once:'),
  h('ol', { class: 'steps' }, h('li', {}, 'Open ', h('a', { href: 'https://github.com/settings/personal-access-tokens', target: '_blank', rel: 'noopener' }, 'your keys on GitHub'), ', choose ', h('strong', {}, 'Sketch Studio'), ' and then ', h('strong', {}, 'Edit'), '.'),
    h('li', {}, 'Under ', h('strong', {}, 'Repository access'), ', also pick ', h('strong', {}, SITE_REPO), '.'), h('li', {}, 'Under ', h('strong', {}, 'Permissions'), ', set ', h('strong', {}, 'Actions'), ' to ', h('strong', {}, 'Read and write'), '.'), h('li', {}, 'Choose ', h('strong', {}, 'Update'), ', then come back and try again. The key itself stays the same.')),
  h('p', { class: 'hint' }, 'In a hurry? ', h('a', { href: `https://github.com/${OWNER}/${SITE_REPO}/actions/workflows/update.yml`, target: '_blank', rel: 'noopener' }, 'Open the website\'s page on GitHub'), ' and choose Run workflow.'), h('footer', {}, button('Got it', () => close(), { kind: 'main' }))));

// ---- pieces ----
const tag = p => h('span', { class: `tag ${series(p.series).theme}` }, series(p.series).name);
const flags = p => [p.concerns?.length ? h('span', { class: 'flag bad' }, 'Fact problem') : p.unchecked && h('span', { class: 'flag' }, 'Facts not rechecked'), data.state.now.includes(p.id) && h('span', { class: 'flag go' }, 'Going out now')];

function cover(p, foot) {
  return h('article', { class: 'cover', draggable: data.queue.includes(p), ondragstart: e => e.dataTransfer.setData('text/plain', p.id) },
    h('a', { href: `#edit/${p.id}`, draggable: 'false', 'aria-label': `Open ${p.topic}` }, slide(lookOf(p), 0, '')),
    h('div', { class: 'about' }, h('h3', {}, h('a', { href: `#edit/${p.id}`, draggable: 'false' }, p.topic)), h('p', {}, tag(p), flags(p)), foot));
}

// One time of the day on the timeline. next is the slot that goes out next.
function slotRow(day, s, next) {
  const reel = s.kind === 'reel', p = !reel && post(s.id), posted = s.state === 'posted', isLate = !reel && day === now().day && late().some(x => x.id === s.id), going = p && data.state.now.includes(p.id);
  const [kind, label] = posted ? ['done', 'Posted'] : going ? ['next', 'Going out'] : s.needsOk && p ? ['ask', 'Needs your ok'] : isLate ? ['late', 'Late'] : s === next ? ['next', 'Next'] : ['', ''];
  const readyReels = reel && !posted && data.reels.filter(r => !inLibrary(r) && stageOf(r) === 'ready').length;
  return h('li', { class: kind }, h('time', { datetime: `${day}T${s.time}` }, hour(s.time)), h('span', { class: 'point', 'aria-hidden': 'true' }),
    h('div', { class: 'about' }, h('h3', {}, h('a', { href: reel ? '#reels' : `#edit/${p.id}` }, reel ? (s.reel ? s.topic : 'Reel') : p.topic)),
      h('p', {}, reel ? h('span', { class: 'state' }, posted ? 'Reel' : s.timed ? 'Reel, at the time you chose' : readyReels ? 'The Reel that has waited longest' : 'No Reel is ready yet. If none is by then, a post goes out.') : [tag(p), flags(p).slice(0, 1)])),
    h('div', { class: 'acts' }, label && h('span', { class: `flag ${kind}` }, label), reel && !posted && (s.timed ? reelOf(s.reel) && menu(`More for ${s.topic}`, [['Change the time', () => chooseReelTime(reelOf(s.reel))], ['Take off the schedule', () => untimeReel(reelOf(s.reel))]]) : `${day} ${s.time}` > `${now().day} ${now().time}` && data.reels.some(r => stageOf(r) === 'ready') && button('Choose', () => chooseReelFor(day, s.time), { kind: 'quiet' })), p && !posted && !going && moreFor(p, [s.needsOk && ['Approve', () => ask({ do: 'approve', day, ids: [p.id] })], ['Post now', () => postNow(p.id)]])));
}

// The big card: the one thing that matters most right now
function hero(next, waiting, held) {
  const going = data.state.now.map(post).filter(Boolean), overdue = late(), at = s => `${s.day === now().day ? 'today' : 'tomorrow'} at ${hour(s.time)}`;
  const card = (kind, label, p, text, acts, title = p?.topic) => h('article', { class: 'hero' }, p ? h('a', { class: 'hero-pic', href: `#edit/${p.id}`, 'aria-label': `Open ${p.topic}` }, slide(lookOf(p), 0, '')) : h('div', { class: 'hero-pic dark', 'aria-hidden': 'true' }, icon('reels')),
    h('div', { class: 'hero-text' }, h('p', {}, h('span', { class: `flag ${kind}` }, label)), h('h2', {}, p ? h('a', { href: `#edit/${p.id}` }, title) : title), text), acts && h('div', { class: 'acts' }, acts));
  const say = t => h('p', { class: 'hint' }, t);
  if (going.length) return card('next', going.length > 1 ? `Going out now, with ${going.length - 1} more` : 'Going out now', going[0], h('p', { class: 'hint progress' }, progress()));
  if (overdue.length && !data.state.paused) { const p = post(overdue[0].id), more = overdue.length > 1;
    return card('late', `Late since ${hour(overdue[0].time)}`, p, say(`${held ? 'It goes out by itself once Instagram\'s limit ends.' : 'It should still go out by itself. Post it now if you don\'t want to wait.'}${more ? ` ${many(overdue.length - 1, 'more post')} ${overdue.length > 2 ? 'are' : 'is'} late too.` : ''}`),
      [more ? button(`Post all ${overdue.length}`, catchUp, { kind: 'main', icon: 'send' }) : button('Post now', () => postNow(p.id), { kind: 'main', icon: 'send' }), button('New time', () => chooseTime(p.id))]); }
  if (waiting.length) { const w = waiting[0], p = post(w.id), more = waiting.length > 1;
    return card('ask', more ? `${waiting.length} posts need your ok` : 'Needs your ok', p, say(`Planned for ${at(w)}. It stays here until you approve it.`),
      [button(more ? `Approve all ${waiting.length}` : 'Approve', () => ask([...new Set(waiting.map(x => x.day))].map(day => ({ do: 'approve', day }))), { kind: 'main', icon: 'check' }), h('a', { class: 'btn', href: `#edit/${p.id}` }, 'Look at it')]); }
  if (next?.timed) { const r = reelOf(next.reel); return card('next', `Next, ${at(next)}`, null, say(data.state.paused ? 'It waits until you resume posting.' : 'This Reel goes out by itself, at the time you chose.'), r && [button('Change the time', () => chooseReelTime(r)), button('Take off the schedule', () => untimeReel(r))], next.topic); }
  if (next?.kind === 'reel') { const ready = data.reels.some(r => !inLibrary(r) && stageOf(r) === 'ready');
    return card('next', `Next, ${at(next)}`, null, say(data.state.paused ? 'It waits until you resume posting.' : ready ? 'The Reel that has waited longest goes out by itself.' : 'No Reel is ready yet. If none is by then, a post takes its place.'), [h('a', { class: 'btn', href: '#reels' }, 'See Reels'), h('a', { class: 'btn', href: '#library' }, 'See posts')], 'A Reel goes out next'); }
  if (next) { const p = post(next.id); return card('next', `Next, ${at(next)}`, p, say(data.state.paused ? 'It waits until you resume posting.' : 'It goes out by itself.'), [button('Post now', () => postNow(p.id), { icon: 'send' }), button('New time', () => chooseTime(p.id))]); }
  return h('div', { class: 'empty' }, h('p', {}, 'Nothing is lined up yet.'), freePosts().length ? h('a', { class: 'btn', href: '#library' }, 'Choose a post') : h('a', { class: 'btn main', href: '#create' }, 'Write a post'));
}

function activity(list) {
  return h('ul', { class: 'activity' }, list.map(a => h('li', { class: a.ok ? '' : 'bad' }, icon(a.ok ? 'check' : 'alert'), h('p', {}, a.text), h('time', { datetime: a.at }, ago(a.at)))));
}

// What is happening to a post that is on its way out
function progress() {
  if (run.failed && !run.busy && !sending.length) return ['The last try did not work. It will be tried again within the hour. ', h('a', { href: run.url, target: '_blank', rel: 'noopener' }, 'See what went wrong')];
  const step = run.busy ? run.step : 'starting up';
  return `${step[0].toUpperCase()}${step.slice(1)}. You can leave this page.`;
}

// ---- screens ----
const STAGES = { held: ['bad', 'Held for you'], ask: ['go', 'Waiting for your yes'], ready: ['go', 'Ready'], drawing: ['', 'The video is being drawn'], change: ['', 'Will be changed tonight'], making: ['', 'Being checked and made'], use: ['', 'Will be made tonight'], spare: ['', 'Spare'], posted: ['', 'Posted'] };
const VERDICTS = { confirmed: ['go', 'Confirmed'], advice: ['', 'Advice'], partly: ['bad', 'Partly true'], unconfirmed: ['bad', 'Not confirmed'], wrong: ['bad', 'Wrong'] };
const clean = s => String(s ?? '').replace(/==/g, ''), firstOks = () => data.settings.reels?.approve_first ?? 5, oks = () => data.state.reelOks ?? 0;
// The same rules as src/reels.mjs, for showing. GitHub decides again before anything is posted.
const stageOf = r => (r.posted ? 'posted' : r.check?.change ? 'change' : r.video ? (r.video.rendering || r.video.failed ? 'drawing' : r.check?.approved ? 'ready' : r.check?.open.length || r.video.hold ? 'held' : oks() < firstOks() ? 'ask' : 'ready') : r.story.use ? 'use' : r.story.spare ? 'spare' : 'making');
const goingOut = name => (data.state.reels ?? []).some(r => r.name === name && r.now);
const reelFile = (r, f, type) => { const url = (r.posted ?? r.video)?.files?.[f]; return url ? Promise.resolve(url) : openFile(`reels/posted/${r.name}/${f === 'video' ? 'reel.mp4' : 'cover.jpg'}`, type); };

// The words, what is wrong with them, and where each claim comes from
const promised = r => [r.story.promise && h('p', { class: 'hint' }, `What viewers get: ${r.story.promise}`), r.check?.change && h('p', { class: 'hint' }, `You asked: ${r.check.change}`)];
// One line that says how serious it is. The notes themselves open with a tap, so a card stays short
function factNotes(r) {
  const n = sortNotes(r.check?.open); if (!r.check?.open.length || r.posted) return null;
  return h('details', { class: `notes ${n.wrong.length ? 'bad' : ''}` }, h('summary', {}, icon('alert'), h('span', {}, h('strong', {}, 'Fact check: '), countNotes(n))), h('ul', {}, [...n.wrong, ...n.look, ...n.fine].map(o => h('li', {}, h('p', {}, h('span', { class: `flag ${n.wrong.includes(o) ? 'bad' : n.fine.includes(o) ? 'done' : ''}` }, o.label), ' ', o.text), o.more && h('small', {}, o.more)))));
}
function scriptParts(r, open = false, lead = true) {
  const c = r.check, source = k => k.url && /^https:/.test(k.url) && h('p', { class: 'hint' }, k.quote && `“${k.quote}” `, h('a', { href: k.url, target: '_blank', rel: 'noopener' }, new URL(k.url).hostname.replace('www.', '')));
  return [lead && promised(r), factNotes(r),
    r.video?.hold && !c?.approved && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, `Check the video: ${r.video.hold}`)),
    h('details', { open }, h('summary', {}, 'Script'), h('div', { class: 'script' }, r.story.scenes.map(s => h('p', {}, s.say)))),
    c?.claims.length > 0 && h('details', {}, h('summary', {}, `Sources for ${many(c.claims.length, 'claim')}`), h('ul', { class: 'claims' }, c.claims.map(k => h('li', {}, h('p', {}, h('span', { class: `flag ${VERDICTS[k.verdict]?.[0] ?? ''}` }, VERDICTS[k.verdict]?.[1] ?? k.verdict), ' ', k.claim), source(k)))))];
}
const reelTitle = r => h('h3', {}, clean(r.story.topic ?? r.story.title));
// The popular video this Reel learned from
const inspiredBy = ({ story: { inspired: i } }) => i && h('p', { class: 'state' }, 'Inspired by: ', h('a', { href: i.link, target: '_blank', rel: 'noopener' }, i.topic), `, ${i.creator}, ${short(i.views)} views (usually ${short(i.usual)})`);
// Extra Reels for the Library: only the owner's tap posts them
const inLibrary = r => !!r.story.library, OLD_NEWS = 5;
const oldNews = r => r.story.dated && r.story.night < addDays(now().day, -OLD_NEWS);
const reelFlags = r => h('p', {}, inLibrary(r) && h('span', { class: 'flag' }, THEMES[r.story.kind] ?? 'Reel'), inLibrary(r) && !r.posted && oldNews(r) && h('span', { class: 'flag bad' }, 'Old news'), !r.posted && h('span', { class: `flag ${STAGES[stageOf(r)][0]}` }, goingOut(r.name) ? 'Going out now' : timeOf(r.name) ? `Goes out ${dayName(timeOf(r.name).day).replace(/^To/, 'to')}, ${hour(timeOf(r.name).time)}` : makingNow(r.name) ? 'Being made now' : r.video?.failed ? 'The video failed' : STAGES[stageOf(r)][1]), r.story.score > 0 && h('span', { class: 'state' }, `Score ${r.story.score} of 100`));

function scriptCard(r) {
  return h('article', { class: 'reel-card' }, reelTitle(r), reelFlags(r), inspiredBy(r), r.story.judged && h('details', {}, h('summary', {}, 'Why this score'), h('p', { class: 'hint' }, r.story.judged)), scriptParts(r),
    makeActs(r));
}
// Everything about getting this Reel made: tonight, right now, or not after all
function makeActs(r) {
  const stage = stageOf(r); if (makingNow(r.name)) return h('p', { class: 'hint' }, 'It is being checked and drawn. You can leave this page.');
  const start = async () => { const got = await makeWhen('Make this Reel?', reelName(r.name)); if (got) ask({ do: got === 'now' ? 'reel-now' : 'reel-use', name: r.name }); };
  const acts = [stage === 'spare' && button('Make this one', start, { icon: 'plus' }), (['use', 'change', 'making'].includes(stage) || r.video?.failed) && button('Make right now', () => ask({ do: 'reel-now', name: r.name }), { icon: 'play' }), ['use', 'change'].includes(stage) && button(stage === 'use' ? 'Cancel' : 'Cancel the change', () => ask({ do: 'reel-cancel', name: r.name }))].filter(Boolean);
  return acts.length > 0 && h('div', { class: 'acts' }, acts);
}

function filmCard(r) {
  const stage = stageOf(r), info = r.posted ?? r.video, own = timeOf(r.name), cover = h('img', { alt: '', class: 'reel-cover' }), sending = goingOut(r.name);
  reelFile(r, 'cover', 'image/jpeg').then(u => { cover.onerror = () => cover.classList.add('none'); cover.src = u; }, () => cover.classList.add('none'));
  const watch = () => dialog(info.topic, () => {
    const v = h('video', { controls: true, playsinline: true, class: 'reel-video' }), wait = h('p', { class: 'hint', role: 'status' }, 'Getting the video');
    reelFile(r, 'video', 'video/mp4').then(u => { v.onloadeddata = () => wait.remove(); v.onerror = () => { wait.textContent = 'This video is no longer stored here. Open it on Instagram.'; v.remove(); }; v.src = u; }, e => { wait.textContent = e.message; v.remove(); });
    return h('div', {}, wait, v, h('p', { class: 'caption-text' }, info.caption));
  });
  const approve = async () => { const n = r.check.open.length; if (!n || await confirm('Approve it with open notes?', `The fact check left notes: ${countNotes(sortNotes(r.check.open))}. If you approve it, it goes out as it is.`, 'Approve anyway')) ask({ do: 'reel-approve', name: r.name }); };
  const change = async () => {
    const box = h('textarea', { rows: 4, id: 'reel-say', maxlength: 1000 });
    const say = await dialog('What should change?', close => h('div', { class: 'field' }, h('label', { for: 'reel-say' }, 'Say it in your own words. It is rewritten, checked and drawn again.'), box, h('footer', {}, button('Cancel', () => close()), button('Change it tonight', () => close({ say: box.value.trim() })), button('Change it now', () => close({ say: box.value.trim(), now: true }), { kind: 'main' }))));
    if (say?.say) ask([{ do: 'reel-change', name: r.name, say: say.say }, say.now && { do: 'reel-now', name: r.name }].filter(Boolean));
  };
  const skip = async () => { if (await confirm('Skip this Reel?', `“${info.topic}” will not go out.`, 'Skip Reel')) ask({ do: 'reel-skip', name: r.name }); };
  const in3d = is3d(data, r.name), remove3d = async () => { if (await confirm('Remove this Reel?', `“${info.topic}” will not go out, and is taken off the list for good.`, 'Remove', 'danger')) ask({ do: '3d-remove', id: r.name }); };
  const send = async () => { if (await confirm('Post this Reel now?', `It goes live on @${data.settings.instagram.username} in a few minutes. Posting outside the usual times can move Reels out of the centre column.`, 'Post now')) ask({ do: 'reel-post', name: r.name }); };
  const sendHeld = async () => { const why = openProblems(r); if (await confirm('Post it as it is?', `${why} It goes live on @${data.settings.instagram.username} in a few minutes.`, 'Post anyway')) ask([{ do: 'reel-approve', name: r.name }, { do: 'reel-post', name: r.name }]); };
  return h('article', { class: 'reel-card film' }, cover, h('div', {}, reelTitle(r), reelFlags(r), inspiredBy(r), r.posted && h('p', { class: 'state' }, `Posted ${ago(r.posted.posted)}`), promised(r)),
    h('div', { class: 'acts' }, button('Watch', watch, { icon: 'play' }), inLibrary(r) && ['held', 'ask'].includes(stage) && !sending && button('Post now', sendHeld, { icon: 'send' }), !inLibrary(r) && ['held', 'ask'].includes(stage) && button('Approve', approve, { kind: 'main', icon: 'check' }), stage === 'ready' && !sending && button('Post now', send, { icon: 'send', ...(inLibrary(r) && !own && { kind: 'main' }) }),
      (stage === 'ready' || (inLibrary(r) && ['held', 'ask'].includes(stage))) && !sending && button(own ? 'Change the time' : 'Schedule', () => chooseReelTime(r), { icon: 'calendar' }),
      ['held', 'ask', 'ready'].includes(stage) && !sending && menu(`More for ${info.topic}`, [own && ['Take off the schedule', () => untimeReel(r)], stage === 'ready' && !inLibrary(r) && !own && !r.video.first && ['Send this one next', () => ask({ do: 'reel-first', name: r.name })], ['Ask for a change', change], !in3d && ['Skip this Reel', skip, 'danger']]),
      in3d && !r.posted && !sending && button('Remove', remove3d, { icon: 'bin' }),
      !r.posted && ['drawing', 'change'].includes(stage) && makeActs(r),
      r.posted?.link && h('a', { class: 'btn', href: r.posted.link, target: '_blank', rel: 'noopener' }, 'Instagram', icon('out')), r.posted?.youtube?.link && h('a', { class: 'btn', href: r.posted.youtube.link, target: '_blank', rel: 'noopener' }, 'YouTube', icon('out'))), h('div', { class: 'more-film' }, scriptParts(r, false, false)));
}

// The website is its own project, so it is read on its own and only when a page needs it
async function refreshWebsite(force) {
  if (!force && web && Date.now() - webAt < 60_000) return;
  webAt = Date.now();
  try { web = await loadWebsite(); } catch (e) { if (!web || web.error) web = { error: e instanceof KeyError ? 'Your key can\'t open the website\'s project yet. Add the techinsketches repository to it on GitHub.' : e.message }; }
  if (!handsFull()) render();
}
async function askWebsite(command) {
  if (webBusy) return; webBusy = true; render(); const before = web.control.log[0]?.at;
  try { web = await sendWebsite([command], LOCAL ? 400 : 5000); webAt = Date.now(); const news = web.control.log.filter(a => !before || a.at > before); for (const a of news) toast(a.text, a.ok); if (command.do === 'fix' && !news.length) toast('The AI is working on the lesson. It can take a few minutes.'); }
  catch (e) { if (e instanceof KeyError) siteKeyHelp(); else toast(e.message, false); }
  finally { webBusy = false; if (!handsFull()) render(); }
}
const site = key => () => { if (!web) { refreshWebsite(); return h('header', { class: 'head' }, h('div', {}, h('h1', {}, VIEWS[key]), h('p', { role: 'status' }, 'Opening the website\'s project'))); } refreshWebsite(); if (web.error) return [h('header', { class: 'head' }, h('h1', {}, VIEWS[key])), h('div', { class: 'empty' }, h('p', {}, web.error), button('Try again', () => { web = null; render(); }))]; return websiteScreens({ w: web, run: web.run, site: data.settings.instagram.website, ask: askWebsite, ago, many, sending: webBusy, redraw: render })[key](); };

let checking = false;
const checkNow = async () => {
  checking = true; render();
  try { const u = await checkUsage(data.usage?.checked); if (u) data.usage = u; else toast('The numbers did not come back in time. Try again in a few minutes.', false); }
  catch (e) { if (e instanceof KeyError) toast('Your Studio key cannot start this. Make a new key with Actions: write.', false, keyLink); else toast(e.message, false); }
  finally { checking = false; render(); }
};
const usageBox = () => usageCard({ usage: data.usage, machine: data.settings.machine, ask, check: checkNow, checking, ago });

const screens = {
  dashboard() { refreshWebsite(); return [usageBox(), dashboard({ stats: data.stats, website: web, seriesName: id => data.settings.series.find(s => s.id === id)?.name, ago, many, redraw: render })].flat(); },
  site: site('site'), lessons: site('lessons'), topics: site('topics'),
  today() {
    const t = now(), days = [t.day, addDays(t.day, 1)], listed = days.map(planned),
      // A post sent by hand leaves the day's list, so it is added back from the posted ones
      byHand = data.posted.filter(p => p.posted && !listed[0].some(s => s.id === p.id)).map(p => ({ id: p.id, state: 'posted', at: clock(new Date(p.posted), conf().timezone) })).filter(s => s.at.day === t.day).map(s => ({ ...s, time: s.at.time })),
      plans = [[...listed[0], ...byHand].sort((a, b) => a.time.localeCompare(b.time)), listed[1]], lined = days.flatMap((d, i) => plans[i].map(s => ({ s, day: d })));
    const found = lined.find(({ s, day }) => s.state === 'waiting' && !s.needsOk && !data.state.now.includes(s.id) && (day > t.day || s.time >= t.time)), next = found && { ...found.s, day: found.day };
    const waiting = lined.filter(({ s }) => s.needsOk && s.kind !== 'reel').map(({ s, day }) => ({ ...s, day })), ready = freePosts().length, hold = data.state.hold, held = !!hold && `${hold.day} ${hold.time}` > `${t.day} ${t.time}`;
    const perDay = conf().times.filter(x => ![...(conf().reel_times ?? []), ...(conf().meme_times ?? [])].includes(x)).length, lasts = perDay ? Math.floor(ready / perDay) : 0;
    const timeline = i => h('ol', { class: 'timeline' }, plans[i].map(s => slotRow(days[i], s, found?.s)));
    const news = data.state.activity.slice(0, allNews ? 12 : 3), off = d => !timesFor(data.state, d, conf()).length;
    return [
      h('header', { class: 'head one-line' }, h('div', {}, h('h1', {}, 'Today'), h('p', {}, `${new Date(`${t.day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}`)), button('Catch up now', catchUp, { icon: 'send' })),
      data.state.paused ? h('div', { class: 'banner warn' }, icon('pause'), h('p', {}, h('strong', {}, 'Posting is paused. '), 'Nothing goes out by itself until you resume.'))
        : held && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, `Instagram is limiting us, so posting waits until ${hold.day === t.day ? 'today' : 'tomorrow'} at ${hour(hold.time)}.`)),
      h('div', { class: 'two-col' },
        h('div', { class: 'stack' }, hero(next, waiting, held),
          h('section', {}, h('h2', {}, 'Today\'s posts'), plans[0].length ? timeline(0) : h('p', { class: 'hint' }, off(t.day) ? 'This is a day off.' : 'Nothing is planned for the rest of today.')),
          plans[1].length > 0 && h('section', {}, h('h2', {}, 'Tomorrow'), timeline(1))),
        h('div', { class: 'stack' },
          h('section', {}, h('h2', {}, 'Coming up'), h('div', { class: 'box' }, h('strong', {}, `${many(ready, 'post')} ready`),
            h('p', { class: 'hint' }, ready ? `${lasts ? `Enough for about ${many(lasts, 'day')}. ` : ''}${plans[1].length ? 'Tomorrow is planned.' : off(days[1]) ? 'Tomorrow is a day off.' : `Tomorrow's are chosen around ${hour(conf().preview_from)} today.`}` : 'Write some more so nothing is missed.'),
            h('a', { class: 'btn', href: ready ? '#calendar' : '#create' }, ready ? 'Choose them yourself' : 'Write posts'))),
          news.length > 0 && h('section', {}, h('h2', {}, 'What happened'), h('p', { class: 'hint' }, `${many(data.postedCount, 'post')} published so far.`), activity(news), data.state.activity.length > 3 && button(allNews ? 'Show less' : 'Show more', () => { allNews = !allNews; render(); }, { kind: 'quiet' })))),
    ];
  },

  create() {
    const used = [...data.queue, ...data.posted, ...data.skipped].map(p => p.topic), jobs = data.state.orders, room = 10 - jobs.length;
    const box = h('textarea', { id: 'topics', rows: 4, value: draftTopics, placeholder: 'How UPI moves money\nStack vs heap', oninput: e => { draftTopics = e.target.value; update(); } });
    const kind = h('select', { id: 'kind' }, h('option', { value: '' }, 'Choose for me'), data.settings.series.map(s => h('option', { value: s.id }, s.name)));
    const level = h('select', { id: 'level' }, h('option', { value: '' }, 'Choose for me'), Object.entries(LEVELS).map(([v, n]) => h('option', { value: v }, n)));
    const list = h('div', { class: 'results' }), ready = h('div', { class: 'ready-bar' }, h('p', { role: 'status' }), button('Write', () => start.click(), { kind: 'main', icon: 'create' }));
    const lines = () => draftTopics.split('\n').map(x => x.trim()).filter(Boolean), hint = h('p', { class: 'hint', role: 'status' });
    const start = button('Write posts', async () => {
      const topics = lines().map(title => ({ title, series: kind.value || ideas.find(i => i.title === title)?.series || seriesFor(title), level: level.value || ideas.find(i => i.title === title)?.level }));
      draftTopics = ''; box.value = ''; update();
      await ask({ do: 'write', topics });
    }, { kind: 'main', icon: 'create' });
    const update = () => {
      const l = lines(), again = l.filter(x => isRepeat(x, used)), long = l.some(x => x.length > 120 || x.length < 3);
      start.disabled = !l.length || l.length > room || long;
      start.querySelector('span').textContent = l.length > 1 ? `Write ${l.length} posts` : 'Write post';
      ready.hidden = !l.length; ready.querySelector('p').textContent = l.length > room ? `Only ${room} more right now` : `${many(l.length, 'topic')} chosen`; ready.querySelector('button').disabled = start.disabled;
      for (const b of list.querySelectorAll('[data-title]')) b.setAttribute('aria-pressed', String(l.includes(b.dataset.title)));
      hint.textContent = l.length > room ? `Only ${room} more can be written right now.` : long ? 'Each topic needs 3 to 120 characters.' : again.length ? `You already have something like "${again[0]}". You can still write it.` : 'One topic per line. Each takes about a minute or two, and nothing is posted until you say so.';
    };
    const ideas = Object.values(data.plan?.picks ?? {}).flat().filter(i => !isRepeat(i.title, [...used, ...jobs.map(j => j.title)])).sort((a, b) => b.score - a.score);
    const kinds = data.settings.series.filter(s => ideas.some(i => i.series === s.id)); if (!kinds.some(s => s.id === ideaKind)) ideaKind = '';
    const toggle = i => { const l = lines(), has = l.includes(i.title); draftTopics = (has ? l.filter(x => x !== i.title) : [...l, i.title]).join('\n'); box.value = draftTopics; update(); };
    const idea = i => h('li', { class: 'idea' }, h('div', { class: 'idea-top' }, tag(i), h('span', { class: 'state' }, LEVELS[i.level]), h('span', { class: 'score', title: 'Expected interest, out of 100' }, i.score)),
      h('h3', {}, h('button', { type: 'button', 'data-title': i.title, 'aria-pressed': 'false', onclick: () => toggle(i) }, i.title)), h('p', { class: 'why' }, i.why));
    const showIdeas = () => { list.replaceChildren(...longList(`ideas ${ideaKind}`, ideas.filter(i => !ideaKind || i.series === ideaKind).slice(0, 40), idea, { class: 'ideas' }, 6)); list.querySelector('.more')?.addEventListener('click', update); update(); };
    showIdeas();
    return [
      h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'What should we explain?'), h('p', {}, 'Type your own topics, or tap an idea below.'))),
      h('div', { class: 'composer' }, h('div', { class: 'field' }, h('label', { for: 'topics' }, 'Your topics'), box), hint,
        h('div', { class: 'pair' }, h('div', { class: 'field' }, h('label', { for: 'kind' }, 'Series'), kind), h('div', { class: 'field' }, h('label', { for: 'level' }, 'Difficulty'), level)), start),
      jobs.length > 0 && h('section', {}, h('h2', {}, 'Being written'), h('ul', { class: 'jobs' }, jobs.map((j, i) => h('li', {}, h('span', { class: `dot ${i < 2 && run.writing && j.key ? 'live' : ''}` }),
        h('p', {}, j.kind === 'write' ? j.title : j.kind === 'revise' ? `Slide ${j.slide} of ${j.title}` : `Facts in ${j.title}`), h('span', { class: 'state' }, j.after && Date.parse(j.after) > Date.now() ? 'Will try again in about an hour' : i < 2 && run.writing && j.key ? 'Being written' : 'In line'))))),
      h('section', {}, h('h2', {}, 'Ideas people are looking for'), ideas.length ? [h('p', { class: 'hint' }, `Found ${ago(data.plan.madeAt)} from tech news, searches in India and Wikipedia readers. Tap one to add it. The number is how well it should do, out of 100.`),
        kinds.length > 1 && pills('Series', [['', 'All', ideas.length], ...kinds.map(s => [s.id, s.name, ideas.filter(i => i.series === s.id).length])], ideaKind, k => { ideaKind = k; showIdeas(); }), list, ready]
        : h('div', { class: 'empty' }, h('p', {}, 'No fresh ideas right now. New ones are found each evening.'))),
    ];
  },

  machine() { const [head, ...rest] = machinePage({ data, ask, ago, videoCard: filmCard, render }); return [head, usageBox(), ...rest]; },

  reels() {
    const byNight = (x, y) => (y.story.night ?? '').localeCompare(x.story.night ?? '') || (y.story.score ?? 0) - (x.story.score ?? 0), on = (...stages) => (data.reels ?? []).filter(r => (r.posted || !inLibrary(r)) && !is3d(data, r.name) && stages.includes(stageOf(r))).sort(byNight), left = firstOks() - oks();
    const times = (conf().reel_times ?? []).map(hour).join(', ') || 'none set';
    const tabs = {
      needs: ['Needs you', on('held', 'ask'), filmCard, 'Watch it with the sound on, then approve it, ask for a change or skip it.', 'Nothing is waiting for you.'],
      timed: ['Scheduled', timedReels(data.state).map(t => reelOf(t.name)).filter(r => r?.video && !r.posted), filmCard, 'These go out by themselves at the time you chose, also the ones from the Library.', 'No Reel has a time of its own. Choose Schedule on any finished Reel.'],
      ready: ['Ready', on('ready').filter(r => !timeOf(r.name)).sort((x, y) => !!y.video.first - !!x.video.first || (x.video.created ?? '').localeCompare(y.video.created ?? '')), filmCard, `The oldest goes first, at the next Reel time (${times}). Choose Schedule to give one its own time.`, 'No Reel is ready. Until one is, a post takes its place.'],
      making: ['Making', on('drawing', 'change', 'use', 'making'), scriptCard, 'New videos are made between 10 pm and 6 am, or right now if you ask.', 'Nothing is being made. New scripts are written every night from 10 pm.'],
      spare: ['Spares', on('spare'), scriptCard, 'Good scripts that were not picked. They are removed after about 10 days.', 'There are no spare scripts.'],
      posted: ['Posted', on('posted').sort((x, y) => (y.posted.posted ?? '').localeCompare(x.posted.posted ?? '')).slice(0, 20), filmCard, 'These are on Instagram, and the newer ones on YouTube too.', 'Reels appear here once they are posted.'],
    };
    const first = Object.keys(tabs).find(k => tabs[k][1].length) ?? 'needs', results = h('div', { class: 'results' });
    const show = k => { const [, list, card, hint, empty] = tabs[k]; results.replaceChildren(...(list.length ? [h('p', { class: 'hint' }, hint), h('div', { class: 'reel-list' }, list.map(card))] : [h('div', { class: 'empty' }, h('p', {}, empty))])); };
    show(reelTab || first);
    return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Old Reels'), h('p', {}, left > 0 ? `You have approved ${oks()} of the first ${firstOks()}. After that, Reels with a clean fact check go out by themselves.` : 'These flat Reels are no longer made, and none goes out by itself. You can still watch, post or schedule one.'))),
      h('div', { class: 'list-page' }, pills('Which Reels', Object.entries(tabs).map(([k, [n, list]]) => [k, n, list.length]), reelTab || first, k => { reelTab = k; show(k); }, 'tabs'), results)];
  },

  calendar() {
    const first = addDays(now().day, week * 7), days = Array.from({ length: 7 }, (_, i) => addDays(first, i)), free = freePosts();
    const drop = (day, time) => ({ ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('target'); }, ondragleave: e => e.currentTarget.classList.remove('target'),
      ondrop: e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove('target'); const id = e.dataTransfer.getData('text/plain'); if (!data.queue.some(p => p.id === id)) return; time ? ask({ do: 'schedule', id, day, time }) : chooseTime(id, day); } });
    const place = async (day, time) => {
      const id = await dialog(time ? `${dayName(day)}, ${hour(time)}` : `Add a post: ${dayName(day)}`, close => h('div', {}, free.length ? h('div', { class: 'grid small' }, free.map(p => h('button', { type: 'button', class: 'cover pickable', onclick: () => close(p.id) }, slide(lookOf(p), 0, ''), h('span', { class: 'name' }, p.topic)))) : h('p', {}, 'No posts are ready to place. Write some in Create.')), { wide: true });
      if (id) time ? ask({ do: 'schedule', id, day, time }) : chooseTime(id, day);
    };
    return [
      h('header', { class: 'head week-head' }, h('div', {}, h('h1', {}, `${new Date(`${first}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })} to ${new Date(`${days[6]}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`), h('p', {}, 'Open times fill by themselves the evening before. ', h('span', { class: 'wide-only' }, 'Drag a post to a day, or choose an open time.'))),
        h('div', { class: 'tools' }, iconButton('Earlier week', 'left', () => { week--; render(); }, { disabled: week <= -3 }), week !== 0 && button('Back to today', () => { week = 0; render(); }), iconButton('Later week', 'right', () => { week++; render(); }, { disabled: week >= 7 }))),
      h('div', { class: 'daystrip', role: 'group', 'aria-label': 'Day' }, days.map((day, i) => { const count = planned(day).length; return h('button', { type: 'button', 'aria-pressed': String(i === dayAt), 'aria-label': `${dayName(day)}, ${many(count, 'post')}`, onclick: () => { dayAt = i; render(); } }, h('span', {}, DAYS[weekday(day)]), h('strong', {}, +day.slice(8)), h('i', { class: count ? 'has' : '' })); })),
      h('div', { class: 'week' }, days.map((day, i) => {
        const past = day < now().day, list = planned(day), usual = past ? [] : timesFor(data.state, day, conf()), room = Math.max(0, usual.length - list.filter(p => !p.extra).length);
        const open = data.state.days[day] && day === now().day ? [] : usual.filter(t => !(conf().reel_times ?? []).includes(t) && !list.some(p => p.time === t) && (day > now().day || t > now().time)).slice(0, room);
        const rows = [...list, ...open.map(time => ({ time, open: true }))].sort((a, b) => a.time.localeCompare(b.time));
        return h('section', { class: `col ${past ? 'past' : ''} ${day === now().day ? 'now' : ''} ${i === dayAt ? 'picked' : ''}`, ...(!past && drop(day)) }, h('h2', {}, h('span', { class: 'wide-only' }, `${DAYS[weekday(day)]} ${+day.slice(8)}`), h('span', { class: 'slim-only' }, dayName(day))),
          rows.map(r => (r.open ? h('button', { type: 'button', class: 'open', 'aria-label': `Choose a post for ${dayName(day)} at ${hour(r.time)}`, onclick: () => place(day, r.time), ...drop(day, r.time) }, hour(r.time), icon('plus'))
            : r.kind === 'reel' ? h('a', { class: `event reel-event ${r.state}`, href: '#reels', onclick: e => { const own = r.timed && reelOf(r.reel); if (r.state !== 'waiting' || `${day} ${r.time}` <= `${now().day} ${now().time}`) return; e.preventDefault(); own ? chooseReelTime(own) : chooseReelFor(day, r.time); } }, h('time', {}, hour(r.time)), h('span', {}, r.reel ? r.topic : 'Reel'))
            : h('a', { class: `event ${series(post(r.id).series).theme} ${r.state}`, href: `#edit/${r.id}`, draggable: r.state === 'waiting', ondragstart: e => e.dataTransfer.setData('text/plain', r.id) }, h('time', {}, hour(r.time)), h('span', {}, post(r.id).topic), r.state === 'posted' ? h('small', {}, 'Posted') : r.needsOk && h('small', {}, 'Needs your ok')))),
          !rows.length && h('p', { class: 'hint' }, past ? 'No posts' : usual.length || data.state.days[day] ? 'All set' : 'Day off'),
          !past && free.length > 0 && button('Add a post', () => place(day), { icon: 'plus', kind: 'slim-only' }));
      })),
      h('section', {}, h('h2', {}, 'Ready to place'), free.length ? longList('to place', free, p => h('li', {}, cover(p, h('div', { class: 'acts' }, button('Schedule', () => chooseTime(p.id))))), { class: 'grid small' }, matchMedia('(max-width: 760px)').matches ? 4 : 12) : h('div', { class: 'empty' }, h('p', {}, 'Every finished post already has a time.'), button('Write more', () => go('create'), { icon: 'create' }))),
    ];
  },

  library() {
    const popular = popularList(data), shelves = { queue: 'Waiting', reels: 'Reels to post', popular: 'Popular topics', posted: 'Posted', skipped: 'Skipped' }, extra = (data.reels ?? []).filter(r => inLibrary(r) && !r.posted), counts = k => (k === 'reels' ? extra.length : k === 'popular' ? popular.length : k === 'posted' ? data.postedCount : data[k].length);
    const tabs = () => pills('Which posts', Object.entries(shelves).map(([k, n]) => [k, n, counts(k)]), shelf, k => { shelf = k; only = ''; render(); }, 'tabs');
    if (shelf === 'reels') {
      const finished = r => !!r.video && !['drawing', 'change'].includes(stageOf(r));
      const list = extra.filter(r => !only || r.story.kind === only).sort((x, y) => finished(y) - finished(x) || (y.video?.created ?? '').localeCompare(x.video?.created ?? '')), kinds = Object.entries(THEMES).map(([k, n]) => [k, n, extra.filter(r => r.story.kind === k).length]).filter(x => x[2]);
      return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Library'), h('p', {}, `Extra Reels that wait for you. None goes out by itself. Up to ${data.settings.reels?.library_per_day ?? 0} new ones are made each night.`))),
        h('div', { class: 'list-page' }, tabs(), kinds.length > 1 && pills('Kind of Reel', [['', 'All', extra.length], ...kinds], only, k => { only = k; render(); }),
          h('div', { class: 'results' }, list.length ? [h('p', { class: 'hint' }, 'Newest first. Watch it, then post it now or choose a time. Leave about an hour between two, so Instagram does not see a burst.'), h('div', { class: 'reel-list' }, list.map(r => (r.video ? filmCard(r) : scriptCard(r))))] : h('div', { class: 'empty' }, h('p', {}, 'No extra Reels yet. New ones are made after 10 pm.'))))];
    }
    if (shelf === 'popular') {
      const kinds = { all: () => true, everybody: n => n.study?.everybody !== false, developers: n => n.study?.everybody === false }, kind = kinds[only] ? only : 'all', on = data.settings.reels?.inspired_per_day > 0;
      const night = now().time >= '22:00' || now().time < '06:00', make = async n => { const got = await makeWhen('Make our version?', `A Reel on “${n.study?.topic || n.title}” is written in our notebook style, with our own words, example and drawings. It is fact-checked and waits under Reels to post. It never goes out by itself.`, { night }); if (got) ask({ do: got === 'now' ? 'popular-now' : 'popular-make', video: n.id }); };
      const acts = { make, on, making: n => makingNow(`popular:${n.id}`), now: !night && (n => ask({ do: 'popular-now', video: n.id })), cancel: n => ask({ do: 'popular-cancel', video: n.id }) };
      return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Library'), h('p', {}, 'Tech videos by others that passed 5 lakh views, at least 3 times what their creator usually gets.'))),
        h('div', { class: 'list-page' }, tabs(), pills('Who it is for', [['all', 'All', popular.length], ['everybody', 'For everyone', popular.filter(kinds.everybody).length], ['developers', 'For developers', popular.filter(kinds.developers).length]], kind, k => { only = k; render(); }),
          h('div', { class: 'results' }, popular.length ? [h('p', { class: 'hint' }, on ? `Most views first. Up to ${data.settings.reels.inspired_per_day} are made into Reels every night by themselves. Choose Make our version for one you want. A topic leaves this list once our Reel on it is written.` : 'Most views first. Learning from popular videos is switched off in the settings file.'), h('div', { class: 'reel-list' }, popular.filter(kinds[kind]).map(n => popularCard(n, acts)))] : h('div', { class: 'empty' }, h('p', {}, 'Nothing here yet. New topics are looked up every night after 10 pm.'))))];
    }
    const results = h('div', { class: 'results' }), here = data.settings.series.filter(s => data[shelf].some(p => p.series === s.id));
    if (!here.some(s => s.id === only)) only = '';
    const day = p => (shelf === 'posted' ? p.posted : p.id.match(/\d{4}-\d\d-\d\d/)?.[0]) ?? '', orders = { ...(shelf === 'queue' && { plan: 'Going out first' }), new: 'Newest first', old: 'Oldest first', name: 'A to Z' }, sort = orders[order] ? order : 'new';
    const when = new Map(shelf === 'queue' ? data.queue.map(p => [p.id, slotOf(p.id)]) : []), key = p => { const s = when.get(p.id); return s ? `${s.day} ${s.time}` : '~'; };
    const by = { plan: (a, b) => key(a).localeCompare(key(b)) || day(a).localeCompare(day(b)), new: (a, b) => day(b).localeCompare(day(a)), old: (a, b) => day(a).localeCompare(day(b)), name: (a, b) => a.topic.localeCompare(b.topic) };
    const card = p => {
      const slot = when.get(p.id), state = data.state.now.includes(p.id) ? 'Going out now' : shelf === 'queue' ? (slot ? `${dayName(slot.day)}, ${hour(slot.time)}` : 'No time set') : shelf === 'posted' ? `Posted ${ago(p.posted)}` : 'Skipped';
      return h('li', { class: 'item' }, h('a', { class: 'item-pic', href: `#edit/${p.id}`, tabindex: -1, 'aria-hidden': 'true' }, slide(lookOf(p), 0, '')),
        h('div', { class: 'item-text' }, h('h3', {}, h('a', { href: `#edit/${p.id}` }, p.topic)), h('p', {}, tag(p), flags(p).slice(0, 1)), h('p', { class: `state ${slot ? 'set' : ''}` }, state)),
        shelf === 'queue' ? moreFor(p, [['Post now', () => postNow(p.id)]]) : menu(`More for ${p.topic}`, shelf === 'posted' ? [['Open', () => go(`edit/${p.id}`)], p.link && ['See on Instagram', () => window.open(p.link, '_blank', 'noopener')], p.images && ['Download pictures and caption', () => pictures(p)]] : [['Bring back', () => ask({ do: 'restore', id: p.id })], ['Open', () => go(`edit/${p.id}`)]]));
    };
    const show = () => {
      const words = search.toLowerCase(), list = data[shelf].filter(p => (!only || p.series === only) && `${p.topic} ${series(p.series).name}`.toLowerCase().includes(words)).sort(by[sort]);
      results.replaceChildren(...(list.length ? longList(`library ${shelf} ${only}`, list, card, { class: 'items' }) : [h('div', { class: 'empty' }, h('p', {}, search ? `Nothing matches "${search}".` : shelf === 'queue' ? 'No posts are waiting. Write some, and they will appear here.' : shelf === 'posted' ? 'Posts appear here once they are on Instagram.' : 'Posts you skip are kept here.'), !search && shelf === 'queue' && button('Write posts', () => go('create'), { icon: 'create', kind: 'main' }))]));
    };
    show();
    return [
      h('header', { class: 'head' }, h('h1', {}, 'Library'), h('div', { class: 'tools' }, h('input', { type: 'search', 'aria-label': 'Search posts', placeholder: 'Search posts', value: search, oninput: e => { search = e.target.value; show(); } }),
        h('select', { 'aria-label': 'Order', onchange: e => { order = e.target.value; render(); } }, Object.entries(orders).map(([k, n]) => h('option', { value: k, ...(k === sort && { selected: true }) }, n))))),
      h('div', { class: 'list-page' },
        tabs(),
        here.length > 1 && pills('Series', [['', 'All'], ...here.map(s => [s.id, s.name, data[shelf].filter(p => p.series === s.id).length])], only, k => { only = k; show(); }),
        shelf === 'posted' && data.postedCount > data.posted.length && h('p', { class: 'hint' }, `The newest ${data.posted.length} are shown.`), results),
    ];
  },

  settings() {
    if (!form || !unsaved()) form = freshForm();
    const f = form, even = n => Array.from({ length: n }, (_, i) => HOURS[n === 1 ? 14 : Math.round(2 + (i * 12) / (n - 1))]),
      spread = n => (conf().meme_times && n % 3 === 0 ? even(n / 3).flatMap(t => [`${String(parseInt(t) - 1).padStart(2, '0')}:45`, t, `${t.slice(0, 2)}:15`]) : even(n)); // a neat row: tech, Reel, meme
    const set = n => { f.times = spread(n); render(); };
    const save = button('Save', async () => { save.disabled = true; if (await ask({ do: 'settings', times: f.times, days_off: f.off, approval: f.approval, series_off: f.hidden })) { form = null; render(); } else touch(); }, { kind: 'main' });
    const said = h('p', { role: 'status' }), savebar = h('div', { class: 'ready-bar' }, said, h('span', { class: 'acts' }, button('Undo', () => { form = null; render(); }), save));
    const touch = () => { const wrong = f.off.length > 6 ? 'Keep at least one posting day' : f.hidden.length >= data.settings.series.length ? 'Keep at least one series on' : ''; savebar.hidden = !unsaved(); said.textContent = wrong || 'Not saved yet'; save.disabled = !!wrong; };
    const choice = (v, title, text) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'approval', value: v, checked: f.approval === v, onchange: () => { f.approval = v; touch(); } }), h('span', {}, h('strong', {}, title), text));
    const flip = (list, x, on) => (on ? list.filter(y => y !== x) : [...list, x]);
    touch();
    return [
      h('header', { class: 'head' }, h('h1', {}, 'Settings')),
      h('div', { class: 'two-col even' },
        h('div', { class: 'stack' },
          h('section', { class: 'card' }, h('h2', {}, 'Schedule'),
            h('div', { class: 'line' }, h('h3', {}, 'Posts a day'), h('div', { class: 'stepper' }, iconButton('One fewer', 'down', () => set(f.times.length - 1), { disabled: f.times.length <= 1 }), h('output', { 'aria-live': 'polite' }, f.times.length), iconButton('One more', 'up', () => set(f.times.length + 1), { disabled: f.times.length >= 10 }))),
            f.times.length > 6 && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, 'More than 6 a day is a lot for a new account. Instagram may show your posts to fewer people or limit the account, and the free writing limits may run out.')),
            h('h3', {}, 'Times'), h('div', { class: 'times' }, f.times.map((t, i) => h('select', { 'aria-label': `Time of post ${i + 1}`, onchange: e => { f.times[i] = e.target.value; f.times.sort(); render(); } }, [...new Set([...HOURS, ...f.times])].sort().filter(x => x === t || !f.times.includes(x)).map(x => h('option', { value: x, ...(x === t && { selected: true }) }, hour(x)))))),
            h('p', { class: 'hint' }, 'India time. Every three posts make one row of your profile: a tech post, then a Reel, then a meme. Keep 3, 6 or 9 a day so the columns stay straight.'),
            h('h3', {}, 'Days'), h('div', { class: 'chips' }, [1, 2, 3, 4, 5, 6, 0].map(d => h('label', {}, h('input', { type: 'checkbox', checked: !f.off.includes(d), onchange: e => { f.off = flip(f.off, d, e.target.checked); touch(); } }), h('span', {}, DAYS[d])))),
            h('p', { class: 'hint' }, 'Changes apply to days that do not have a list yet.')),
          h('section', { class: 'card' }, h('h2', {}, 'Approval'), h('p', { class: 'hint' }, 'Should posts wait for your ok?'), choice('first_days', 'Only in the first week', 'After that, posts go out by themselves.'), choice('always', 'Every day', 'Nothing goes out until you approve it.'), choice('never', 'Never', 'Posts go out without asking you.'))),
        h('div', { class: 'stack' },
          h('section', { class: 'card' }, h('h2', {}, 'Series'), h('p', { class: 'hint' }, 'New posts are written only for the ones that are on.'), h('div', { class: 'switches' }, data.settings.series.map(s => h('label', { class: 'switch' }, h('span', {}, h('strong', {}, s.name), h('small', {}, s.about)), h('input', { type: 'checkbox', role: 'switch', checked: !f.hidden.includes(s.id), onchange: e => { f.hidden = flip(f.hidden, s.id, e.target.checked); touch(); } }))))),
          h('section', { class: 'card' }, h('h2', {}, 'This device'), h('p', { class: 'hint' }, 'Your GitHub key is stored only in this browser. Sign out on shared computers.'), button('Sign out', () => { setKey(null); data = null; login(); })))),
      savebar,
    ];
  },
};

// ---- frame ----
const bar = h('div', { class: 'working', role: 'status' });
function status() {
  const text = sending.length ? 'Saving' : run.busy && !(run.writing && run.step === 'writing posts') ? `Working: ${run.step}` : run.writing ? 'The AI is writing' : '';
  bar.textContent = text; bar.hidden = !text;
  const p = document.querySelector('.progress'); if (p) p.replaceChildren(...[progress()].flat());
}

const powerState = () => (run.off ? { off: true, text: 'Off on GitHub' } : data.state.paused ? { off: true, text: 'Posting is paused' } : { off: false, text: 'Posting is on' });
async function togglePower() {
  if (data.state.paused) ask({ do: 'resume' });
  else if (await confirm('Pause posting?', 'Nothing will be written or posted by itself until you resume. "Post now" still works.', 'Pause')) ask({ do: 'pause' });
}
const power = (before = () => {}) => h('button', { type: 'button', class: `power ${powerState().off ? 'off' : ''}`, onclick: () => { before(); togglePower(); } }, h('i', {}), h('span', {}, powerState().text), h('span', {}, data.state.paused ? 'Resume' : 'Pause'));
// Everything that does not fit in the phone's bottom bar
const more = () => dialog('More', close => h('div', {}, power(() => close()), h('ul', { class: 'more-list' }, [['create', 'Create', 'Write picture posts'], ['reels', 'Old Reels', 'Flat Reels from before'], ['dashboard', 'Dashboard', 'Likes and followers'], ['site', 'Website', 'Lessons and topics'], ['settings', 'Settings', 'Times and series']]
  .map(([v, n, note]) => h('li', {}, h('a', { href: `#${v}`, onclick: () => close() }, icon(v), h('strong', {}, n), h('span', {}, note)))))), { sheet: true });

// Settings being changed. They are kept while you look at another page, until you save or undo them.
const formKey = f => JSON.stringify([f.times, [...f.off].sort(), f.approval, [...f.hidden].sort()]), unsaved = () => !!form && formKey(form) !== form.base;
function freshForm() {
  const c = conf(), f = { times: [...(needsOk(data.state, now().day, { ...c, approval: 'first_days' }) ? c.first_times : c.times)], off: [...(c.days_off ?? [])], approval: c.approval ?? 'first_days', hidden: data.settings.series.filter(s => s.off).map(s => s.id) };
  return { ...f, base: formKey(f) };
}

function render() {
  stale = false;
  const [view, id] = location.hash.slice(1).split('/'), name = VIEWS[view] ? view : view === 'edit' ? 'library' : 'today';
  const e = view === 'edit' && post(id), waiting = e && data.queue.includes(e);
  const y = scrollY, body = e?.fixed ? h('div', { class: 'list-page' }, h('header', { class: 'head' }, h('div', {}, h('h1', {}, e.topic), h('p', {}, 'A ready-made design. It goes out only at a time you give it.')), h('div', { class: 'tools' }, button('Back', () => (history.length > 1 ? history.back() : go('library'))), waiting && !e.container && !data.state.now.includes(id) && button('Post now', () => postNow(id), { kind: 'main', icon: 'send' }), waiting && moreFor(e))),
    h('div', { class: 'reel', tabindex: 0, 'aria-label': 'All slides' }, e.post.slides.map((_, i) => slide(lookOf(e), i))), h('p', { class: 'caption-text' }, e.caption)) : e ? editor({ entry: e, lookOf: p => lookOf(e, p), link: e.link, locked: !waiting || !!e.container || data.state.now.includes(id), jobs: data.state.orders.filter(o => o.id === id), onBack: () => (history.length > 1 ? history.back() : go('library')),
    onPostNow: () => postNow(id), onSave: p => ask({ do: 'save', id, post: p }), onAsk: c => ask(c) }) : h('div', {}, screens[name]());
  const link = (v, label = VIEWS[v]) => h('a', { href: `#${v}`, 'aria-current': v === name ? 'page' : undefined }, icon(v), h('span', {}, label));
  const brand = size => h('a', { class: 'brand', href: '#today' }, h('img', { src: 'icon.png', alt: '', width: size, height: size }), h('span', {}, 'Sketch Studio')), list = views => h('ul', {}, Object.keys(views).map(v => h('li', {}, link(v))));
  const [posts, results, website, setup] = Object.values(AREAS);
  app.classList.toggle('is-editing', !!e);
  app.replaceChildren(
    h('nav', { class: 'side', 'aria-label': 'Main' }, brand(36), list(posts[1]), [results, website].map(([title, views]) => h('div', {}, h('p', {}, title), list(views))), h('div', { class: 'foot' }, list(setup[1]), power())),
    h('header', { class: 'top' }, brand(32), h('button', { type: 'button', class: `power ${powerState().off ? 'off' : ''}`, onclick: more }, h('i', {}), h('span', {}, powerState().text))),
    h('main', { id: 'main', class: name }, bar, name in website[1] && h('nav', { class: 'subnav', 'aria-label': 'Website' }, Object.keys(website[1]).map(v => link(v))), body),
    h('nav', { class: 'tabbar', 'aria-label': 'Main' }, TABS.map(v => link(v)), h('button', { type: 'button', 'aria-haspopup': 'dialog', 'aria-current': TABS.includes(name) ? undefined : 'true', onclick: more }, icon('more'), h('span', {}, 'More'))));
  document.title = `${e ? e.topic : VIEWS[name]} | Sketch Studio`;
  status(); scrollTo(0, y);
}

function login(problem) {
  const error = h('p', { class: 'error', role: 'alert' }, problem ?? ''), connect = h('button', { type: 'submit', class: 'btn main', disabled: true }, 'Connect');
  const box = h('input', { id: 'key', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_…', oninput: () => { connect.disabled = !box.value.trim(); } });
  const paste = navigator.clipboard?.readText && button('Paste', async () => {
    try { box.value = (await navigator.clipboard.readText()).trim(); error.textContent = box.value ? '' : 'Nothing is copied yet. Copy the key on GitHub first.'; } catch { error.textContent = 'The browser did not allow pasting. Press and hold in the box, then choose Paste.'; }
    connect.disabled = !box.value; (box.value ? connect : box).focus();
  });
  const step = (title, ...kids) => h('li', {}, h('div', {}, h('h2', {}, title), ...kids));
  app.replaceChildren(h('main', { class: 'login' }, h('header', {}, h('img', { src: 'icon.png', alt: '', width: 72, height: 72 }), h('h1', {}, 'Sketch Studio'), h('p', {}, 'Connect this browser to your posts. You do this once on each device.')),
    h('form', { onsubmit: async e => {
      e.preventDefault(); if (!box.value.trim()) return box.focus();
      connect.disabled = true; connect.textContent = 'Checking your key'; error.textContent = ''; setKey(box.value.trim());
      try { await refresh(); render(); try { localStorage.setItem('studio-seen', '1'); } catch {} } catch (x) { setKey(null); error.textContent = x.message; connect.disabled = false; connect.textContent = 'Connect'; }
    } }, h('ol', { class: 'key-steps' },
      step('Open GitHub', h('p', {}, 'Most of the form is already filled in for you.'), h('a', { class: 'btn', href: keyLink, target: '_blank', rel: 'noopener' }, 'Make a key on GitHub', icon('out'))),
      step('Choose your projects', h('p', {}, 'Under ', h('strong', {}, 'Repository access'), ', choose ', h('strong', {}, 'Only select repositories'), '. Pick ', h('strong', {}, REPO), ' and ', h('strong', {}, SITE_REPO), '. Then choose ', h('strong', {}, 'Generate token'), ' and copy it.')),
      step('Paste the key here', h('label', { for: 'key', class: 'sr-only' }, 'Your key'), h('div', { class: 'paste' }, box, paste), error, connect))),
    h('p', { class: 'hint' }, `The key can read ${REPO} and ${SITE_REPO}, and start their automatic jobs. It can't change your code or see your Instagram login. It stays in this browser.`)));
}

addEventListener('hashchange', () => { if (data && getKey()) { render(); scrollTo(0, 0); } });
// The opening screen is in index.html, so it shows before this file has even arrived. boot.js chooses bulb or outline.
const opening = document.getElementById('load'), root = document.documentElement;
const tell = (part, text) => { opening.style.setProperty('--done', part); opening.querySelector('p').textContent = text; };
function troubled(title, text) {
  root.classList.remove('returning'); root.classList.add('first'); opening.className = 'sad';
  opening.querySelector('h1').textContent = title; opening.querySelector('p').textContent = text; opening.querySelector('button').hidden = false;
}
const opened = () => { clearTimeout(slow); try { localStorage.setItem('studio-seen', '1'); } catch {} opening.classList.add('lit', 'bye'); setTimeout(() => opening.remove(), 600); };
opening.querySelector('button').addEventListener('click', () => location.reload());
const slow = setTimeout(() => { if (getKey() && !data) { root.classList.remove('returning'); root.classList.add('first'); tell(.5, 'Still going. GitHub is slower than usual.'); opening.querySelector('button').hidden = false; } }, 12_000);
(async () => {
  if (!getKey()) { opening.remove(); login(); }
  else {
    tell(.15, 'Getting your posts');
    try { await refresh(n => (n === 1 ? tell(.6, 'Getting what was published') : tell(.9, 'Drawing the page'))); render(); tell(1, 'Ready'); opened(); }
    catch (e) { clearTimeout(slow); if (e instanceof KeyError) { opening.remove(); fail(e); } else troubled('Can\'t open your posts', `${e.message} Your posts are safe.`); }
  }
  setTimeout(watch, 8000);
})();
