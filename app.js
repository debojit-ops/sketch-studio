import { OWNER, REPO, KeyError, openFile, loadWebsite, sendWebsite, getKey, keyLink, load, loadState, send, setKey, startWebsite, websiteRun, working, SITE_REPO } from './github.js';
import { h, button, iconButton, icon, menu, dialog, confirm, toast, slide } from './ui.js';
import { editor } from './editor.js';
import { addDays, clock, seriesFor, timesFor, needsOk, weekday } from './lib/schedule.js';
import { isRepeat } from './lib/topics.js';
import { predict } from './predict.js';
import { dashboard } from './dashboard.js';
import { websiteScreens } from './website.js';

const app = document.getElementById('app');
const AREAS = { dashboard: ['Dashboard', { dashboard: 'Dashboard' }], instagram: ['Instagram', { today: 'Today', create: 'Create', reels: 'Reels', calendar: 'Calendar', library: 'Library', settings: 'Settings' }], website: ['Website', { site: 'Overview', lessons: 'Lessons', topics: 'Topics' }] };
const VIEWS = Object.assign({}, ...Object.values(AREAS).map(a => a[1])), areaOf = v => Object.keys(AREAS).find(k => v in AREAS[k][1]);
let web = null, webBusy = false, webAt = 0;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], LEVELS = { easy: 'Easy', medium: 'Medium', deep: 'Deep' };
const HOURS = Array.from({ length: 18 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);
let data, run = { busy: false }, sending = [], raw = '', timer, week = 0, shelf = 'queue', search = '', draftTopics = '', form = null;

const conf = () => data.settings.schedule, now = () => clock(new Date(), conf().timezone);
const series = id => data.settings.series.find(s => s.id === id) ?? { name: id, theme: 'blue' };
const post = id => data.queue.find(p => p.id === id) ?? data.posted.find(p => p.id === id) ?? data.skipped.find(p => p.id === id);
const lookOf = (e, p = e.post) => ({ ...p, id: e.topic, series: series(e.series).name, theme: series(e.series).theme, handle: data.settings.instagram.username, website: data.settings.instagram.website });
const hour = t => { const n = parseInt(t); return `${n % 12 || 12} ${n < 12 ? 'am' : 'pm'}`; };
const dayName = d => (d === now().day ? 'Today' : d === addDays(now().day, 1) ? 'Tomorrow' : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const go = path => { location.hash = path; };

// Everything planned for a day, earliest first
function planned(day) {
  const listed = (data.state.days[day]?.posts ?? []).filter(p => p.state !== 'skipped').map(p => ({ ...p, needsOk: data.state.days[day].needsOk && !p.ok && p.state === 'waiting' }));
  const pins = data.state.pinned.filter(p => p.day === day).map(p => ({ ...p, topic: post(p.id)?.topic, state: 'waiting', ok: true }));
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
async function refresh() {
  const before = data, [fresh, busy] = await Promise.all([load(), working().catch(() => run)]);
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

// Keeps the page up to date: often while something is happening, rarely otherwise.
async function watch() {
  clearTimeout(timer);
  if (getKey() && data && !document.hidden && !sending.length) {
    try {
      const was = run, [tick, busy] = await Promise.all([loadState(), working()]);
      run = busy;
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
const handsFull = () => dragging || typing() || !!document.querySelector('dialog[open], :popover-open');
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

async function chooseTime(id, day) {
  const slot = slotOf(id), first = day ?? slot?.day ?? now().day;
  const got = await dialog(slot ? 'Move this post' : 'Schedule this post', close => {
    const date = h('input', { type: 'date', id: 'when-day', value: first, min: now().day, max: addDays(now().day, 60), onchange: () => fill() }), time = h('select', { id: 'when-time' }), note = h('p', { class: 'hint' });
    const save = button('Schedule', () => close({ day: date.value, time: time.value }), { kind: 'main' });
    const fill = () => {
      const used = planned(date.value).filter(p => p.id !== id).map(p => p.time), free = HOURS.filter(t => !used.includes(t) && (date.value > now().day || t > now().time)), usual = timesFor(data.state, date.value || first, conf());
      time.replaceChildren(...free.map(t => h('option', { value: t }, `${hour(t)}${usual.includes(t) ? ' (usual time)' : ''}`)));
      const best = free.find(t => usual.includes(t)); if (best) time.value = best;
      save.disabled = !free.length || !date.value; note.textContent = free.length ? 'India time. GitHub can be a little late.' : 'No hours are left on this day. Choose another.';
    };
    fill();
    return h('div', {}, h('p', {}, post(id).topic), h('div', { class: 'pair' }, h('div', { class: 'field' }, h('label', { for: 'when-day' }, 'Day'), date), h('div', { class: 'field' }, h('label', { for: 'when-time' }, 'Time'), time)), note, h('footer', {}, button('Cancel', () => close()), save));
  });
  if (got) ask({ do: 'schedule', id, ...got });
}

async function swap(slot) {
  const got = await dialog('Swap for another post', close => {
    const list = freePosts();
    return h('div', {}, list.length ? h('div', { class: 'grid small' }, list.map(p => h('button', { type: 'button', class: 'cover pickable', onclick: () => close(p.id) }, slide(lookOf(p), 0), h('span', { class: 'name' }, p.topic)))) : h('p', {}, 'No other posts are ready. Write some in Create first.'));
  }, { wide: true });
  if (got) ask([{ do: 'unplan', id: slot.id }, { do: 'schedule', id: got, day: slot.day, time: slot.time }]);
}
const skip = async id => { if (await confirm('Skip this post?', `"${post(id).topic}" will not go out. You can bring it back from the Library.`, 'Skip post')) ask({ do: 'skip', id }); };

const moreFor = p => {
  if (data.state.now.includes(p.id)) return null;
  const slot = slotOf(p.id), later = slot && (slot.day > now().day || slot.time > now().time);
  return menu(`More for ${p.topic}`, [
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
const late = () => planned(now().day).filter((p, i, l) => !l.slice(0, i + 1).some(q => q.kind === 'reel' && q.state === 'waiting') && p.state === 'waiting' && !p.needsOk && p.time <= now().time && !data.state.now.includes(p.id));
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

function slotRow(day, s) {
  if (s.kind === 'reel') return h('li', { class: `slot ${s.state === 'posted' ? 'over' : ''}` }, h('time', { datetime: `${day}T${s.time}` }, hour(s.time)), h('a', { class: 'mini reel-mini', href: '#reels', 'aria-label': 'Open Reels' }, icon('reels')),
    h('div', { class: 'about' }, h('h3', {}, h('a', { href: '#reels' }, s.reel ? s.topic : 'Reel')), h('p', {}, h('span', { class: 'flag go' }, 'Reel'), h('span', { class: 'state' }, s.state === 'posted' ? 'Posted' : 'The Reel that has waited longest, or a post if none may go out yet'))));
  const p = post(s.id), over = s.state === 'posted';
  return h('li', { class: `slot ${over ? 'over' : ''}` }, h('time', { datetime: `${day}T${s.time}` }, hour(s.time)),
    h('a', { class: 'mini', href: `#edit/${p.id}`, 'aria-label': `Open ${p.topic}` }, slide(lookOf(p), 0, '')),
    h('div', { class: 'about' }, h('h3', {}, h('a', { href: `#edit/${p.id}` }, p.topic)), h('p', {}, tag(p), flags(p), h('span', { class: 'state' }, over ? 'Posted' : s.needsOk ? 'Waiting for your ok' : 'Will go out by itself'))),
    !over && h('div', { class: 'acts' }, s.needsOk && button('Approve', () => ask({ do: 'approve', day, ids: [p.id] }), { kind: 'main' }), button('Post now', () => postNow(p.id), { icon: 'send' }), moreFor(p)));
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
function scriptParts(r, open = false) {
  const c = r.check, source = k => k.url && /^https:/.test(k.url) && h('p', { class: 'hint' }, k.quote && `“${k.quote}” `, h('a', { href: k.url, target: '_blank', rel: 'noopener' }, new URL(k.url).hostname.replace('www.', '')));
  return [c?.change && h('p', { class: 'hint' }, `You asked: ${c.change}`),
    c?.open.length > 0 && !r.posted && h('div', { class: 'banner warn' }, icon('alert'), h('div', {}, h('p', {}, h('strong', {}, `The fact check found ${many(c.open.length, 'problem')}`)), h('ul', { class: 'steps' }, c.open.map(o => h('li', {}, o.problem))))),
    r.video?.hold && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, `Check the video: ${r.video.hold}`)),
    h('details', { open }, h('summary', {}, 'Script'), h('div', { class: 'script' }, r.story.scenes.map(s => h('p', {}, s.say)))),
    c?.claims.length > 0 && h('details', {}, h('summary', {}, `Sources for ${many(c.claims.length, 'claim')}`), h('ul', { class: 'claims' }, c.claims.map(k => h('li', {}, h('p', {}, h('span', { class: `flag ${VERDICTS[k.verdict]?.[0] ?? ''}` }, VERDICTS[k.verdict]?.[1] ?? k.verdict), ' ', k.claim), source(k)))))];
}
const reelTitle = r => h('h3', {}, clean(r.story.topic ?? r.story.title));
const reelFlags = r => h('p', {}, r.story.best && h('span', { class: 'flag go' }, 'Best 2'), h('span', { class: `flag ${STAGES[stageOf(r)][0]}` }, goingOut(r.name) ? 'Going out now' : STAGES[stageOf(r)][1]), r.story.score > 0 && h('span', { class: 'state' }, `Score ${r.story.score} of 100`));

function scriptCard(r) {
  return h('article', { class: 'reel-card' }, reelTitle(r), reelFlags(r), r.story.judged && h('p', { class: 'hint' }, r.story.judged), scriptParts(r),
    stageOf(r) === 'spare' && h('div', { class: 'acts' }, button('Make this one tonight', () => ask({ do: 'reel-use', name: r.name }), { icon: 'plus' })));
}

function filmCard(r) {
  const stage = stageOf(r), info = r.posted ?? r.video, cover = h('img', { alt: '', class: 'reel-cover' }), sending = goingOut(r.name);
  reelFile(r, 'cover', 'image/jpeg').then(u => { cover.onerror = () => cover.classList.add('none'); cover.src = u; }, () => cover.classList.add('none'));
  const watch = () => dialog(info.topic, () => {
    const v = h('video', { controls: true, playsinline: true, class: 'reel-video' }), wait = h('p', { class: 'hint', role: 'status' }, 'Getting the video');
    reelFile(r, 'video', 'video/mp4').then(u => { v.onloadeddata = () => wait.remove(); v.onerror = () => { wait.textContent = 'This video is no longer stored here. Open it on Instagram.'; v.remove(); }; v.src = u; }, e => { wait.textContent = e.message; v.remove(); });
    return h('div', {}, wait, v, h('p', { class: 'caption-text' }, info.caption));
  });
  const approve = async () => { const n = r.check.open.length; if (!n || await confirm('Approve it with open problems?', `The fact check found ${many(n, 'problem')} in this Reel. If you approve it, it goes out as it is.`, 'Approve anyway')) ask({ do: 'reel-approve', name: r.name }); };
  const change = async () => {
    const box = h('textarea', { rows: 4, id: 'reel-say', maxlength: 1000 });
    const say = await dialog('What should change?', close => h('div', { class: 'field' }, h('label', { for: 'reel-say' }, 'Say it in your own words. It is rewritten, checked and drawn again tonight.'), box, h('footer', {}, button('Cancel', () => close()), button('Send', () => close(box.value.trim()), { kind: 'main' }))));
    if (say) ask({ do: 'reel-change', name: r.name, say });
  };
  const skip = async () => { if (await confirm('Skip this Reel?', `“${info.topic}” will not go out.`, 'Skip Reel')) ask({ do: 'reel-skip', name: r.name }); };
  const send = async () => { if (await confirm('Post this Reel now?', `It goes live on @${data.settings.instagram.username} in a few minutes. Posting outside the usual times can move Reels out of the centre column.`, 'Post now')) ask({ do: 'reel-post', name: r.name }); };
  return h('article', { class: 'reel-card film' }, cover, h('div', {}, reelTitle(r), reelFlags(r), r.posted && h('p', { class: 'state' }, `Posted ${ago(r.posted.posted)}`), scriptParts(r),
    h('div', { class: 'acts' }, button('Watch', watch, { icon: 'play' }), ['held', 'ask'].includes(stage) && button('Approve', approve, { kind: 'main', icon: 'check' }), stage === 'ready' && !sending && button('Post now', send, { icon: 'send' }),
      ['held', 'ask', 'ready'].includes(stage) && !sending && [button('Ask for a change', change), button('Skip', skip)], r.posted?.link && h('a', { class: 'btn', href: r.posted.link, target: '_blank', rel: 'noopener' }, 'See on Instagram'), r.posted?.youtube?.link && h('a', { class: 'btn', href: r.posted.youtube.link, target: '_blank', rel: 'noopener' }, 'See on YouTube'))));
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

const screens = {
  dashboard() { refreshWebsite(); return dashboard({ stats: data.stats, website: web, seriesName: id => data.settings.series.find(s => s.id === id)?.name, ago, many, redraw: render }); },
  site: site('site'), lessons: site('lessons'), topics: site('topics'),
  today() {
    const t = now(), days = [t.day, addDays(t.day, 1)], next = days.flatMap(d => planned(d).map(p => ({ ...p, day: d }))).find(p => p.state === 'waiting' && !p.needsOk && (p.day > t.day || p.time >= t.time));
    const waiting = days.flatMap(d => planned(d).filter(p => p.needsOk).map(p => ({ ...p, day: d }))), ready = freePosts().length;
    const title = data.state.paused ? 'Posting is paused' : data.state.hold && `${data.state.hold.day} ${data.state.hold.time}` > `${t.day} ${t.time}` ? `Instagram is limiting us: posting waits until ${data.state.hold.day === t.day ? 'today' : 'tomorrow'} at ${hour(data.state.hold.time)}` : next ? `Next post ${next.day === t.day ? 'today' : 'tomorrow'} at ${hour(next.time)}` : waiting.length ? `${many(waiting.length, 'post')} waiting for your ok` : 'Nothing is lined up yet';
    return [
      h('header', { class: 'head' }, h('div', {}, h('h1', {}, title), h('p', {}, `${many(ready, 'more post')} ready to use. ${many(data.postedCount, 'post')} published so far.`)),
        waiting.length > 0 && button(waiting.length === 1 ? 'Approve it' : `Approve all ${waiting.length}`, () => ask(days.filter(d => waiting.some(w => w.day === d)).map(day => ({ do: 'approve', day }))), { kind: 'main', icon: 'check' }),
        button(late().length ? `Catch up now (${late().length} late)` : 'Catch up now', catchUp, { icon: 'send', kind: late().length ? 'main' : '' })),
      data.state.now.length > 0 && h('div', { class: 'banner' }, icon('send'), h('div', {}, h('p', {}, h('strong', {}, `Going out now: ${data.state.now.map(id => post(id)?.topic).filter(Boolean).join(', ')}`)), h('p', { class: 'progress' }, progress()))),
      days.map(day => {
        const list = planned(day), off = !timesFor(data.state, day, conf()).length;
        return h('section', { class: 'day' }, h('h2', {}, dayName(day)), list.length ? h('ol', { class: 'line' }, list.map(s => slotRow(day, s)))
          : h('div', { class: 'empty' }, h('p', {}, off ? 'This is a day off.' : day === t.day ? 'Nothing is planned for the rest of today.' : `Posts for tomorrow are chosen around ${hour(conf().preview_from)} today.`), freePosts().length > 0 && button('Choose a post yourself', () => go('library'))));
      }),
      data.state.activity.length > 0 && h('section', {}, h('h2', {}, 'What happened'), activity(data.state.activity.slice(0, 8))),
    ];
  },

  create() {
    const used = [...data.queue, ...data.posted, ...data.skipped].map(p => p.topic), jobs = data.state.orders, room = 10 - jobs.length;
    const box = h('textarea', { id: 'topics', rows: 4, value: draftTopics, placeholder: 'How UPI moves money\nStack vs heap', oninput: e => { draftTopics = e.target.value; update(); } });
    const kind = h('select', { id: 'kind' }, h('option', { value: '' }, 'Choose for me'), data.settings.series.map(s => h('option', { value: s.id }, s.name)));
    const level = h('select', { id: 'level' }, h('option', { value: '' }, 'Choose for me'), Object.entries(LEVELS).map(([v, n]) => h('option', { value: v }, n)));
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
      hint.textContent = l.length > room ? `Only ${room} more can be written right now.` : long ? 'Each topic needs 3 to 120 characters.' : again.length ? `You already have something like "${again[0]}". You can still write it.` : 'One topic per line. Each takes about a minute or two, and nothing is posted until you say so.';
    };
    const ideas = Object.values(data.plan?.picks ?? {}).flat().filter(i => !isRepeat(i.title, [...used, ...jobs.map(j => j.title)])).sort((a, b) => b.score - a.score);
    update();
    return [
      h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'What should we explain?'))),
      h('div', { class: 'composer' }, h('div', { class: 'field' }, h('label', { for: 'topics' }, 'Your topics'), box), hint,
        h('div', { class: 'pair' }, h('div', { class: 'field' }, h('label', { for: 'kind' }, 'Series'), kind), h('div', { class: 'field' }, h('label', { for: 'level' }, 'Difficulty'), level)), start),
      jobs.length > 0 && h('section', {}, h('h2', {}, 'Being written'), h('ul', { class: 'jobs' }, jobs.map((j, i) => h('li', {}, h('span', { class: `dot ${i < 2 && run.writing && j.key ? 'live' : ''}` }),
        h('p', {}, j.kind === 'write' ? j.title : j.kind === 'revise' ? `Slide ${j.slide} of ${j.title}` : `Facts in ${j.title}`), h('span', { class: 'state' }, j.after && Date.parse(j.after) > Date.now() ? 'Will try again in about an hour' : i < 2 && run.writing && j.key ? 'Being written' : 'In line'))))),
      h('section', {}, h('h2', {}, 'Ideas people are looking for'), ideas.length ? [h('p', { class: 'hint' }, `Found ${ago(data.plan.madeAt)} from tech news, searches in India and Wikipedia readers. The score is how well each should do.`),
        h('ul', { class: 'ideas' }, ideas.slice(0, 24).map(i => h('li', {}, h('span', { class: 'score', title: 'Expected interest, out of 100' }, i.score), h('div', {}, h('h3', {}, i.title), h('p', {}, tag(i), h('span', { class: 'state' }, LEVELS[i.level])), h('p', { class: 'why' }, i.why)),
          button('Use', e => { draftTopics = [...lines(), i.title].join('\n'); box.value = draftTopics; update(); e.currentTarget.disabled = true; toast('Added to your topics'); }, { icon: 'plus', disabled: lines().includes(i.title), 'aria-label': `Use ${i.title}` }))))]
        : h('div', { class: 'empty' }, h('p', {}, 'No fresh ideas right now. New ones are found each evening.'))),
    ];
  },

  reels() {
    const all = [...data.reels ?? []].sort((x, y) => (y.story.night ?? '').localeCompare(x.story.night ?? '') || (y.story.best ? 1 : 0) - (x.story.best ? 1 : 0) || (y.story.score ?? 0) - (x.story.score ?? 0)), on = (...stages) => all.filter(r => stages.includes(stageOf(r)));
    const part = (title, hint, list, card, empty) => h('section', {}, h('h2', {}, title), h('p', { class: 'hint' }, hint), list.length ? h('div', { class: 'reel-list' }, list.map(card)) : h('div', { class: 'empty' }, h('p', {}, empty)));
    const last = all.find(r => r.story.night)?.story.night, left = firstOks() - oks(), five = all.filter(r => r.story.night === last && last), older = on('spare').filter(r => r.story.night !== last);
    const soon = [...on('ready')].sort((x, y) => (x.video.created ?? '').localeCompare(y.video.created ?? '')), posted = [...on('posted')].sort((x, y) => (y.posted.posted ?? '').localeCompare(x.posted.posted ?? ''));
    return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Reels'), h('p', {}, left > 0 ? `You have approved ${oks()} of the first ${firstOks()}. After that, Reels with a clean fact check go out by themselves.` : 'Reels with a clean fact check go out by themselves. Any with a problem wait here for you.'))),
      part('Needs you', 'Watch it with the sound on, then approve it, ask for a change or skip it.', on('held', 'ask'), filmCard, 'Nothing is waiting for you.'),
      part('Ready to go out', `The oldest goes first, at the next Reel time (${(conf().reel_times ?? []).map(hour).join(' and ') || 'none set'}).`, soon, filmCard, 'No Reel is ready. Until one is, a post takes its place.'),
      on('drawing', 'change', 'use', 'making').length > 0 && part('Being made', 'New videos are made between 10 pm and 6 am.', on('drawing', 'change', 'use', 'making'), scriptCard, ''),
      five.length > 0 && part(`Scripts from the night of ${new Date(`${last}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`, 'The best 2 become videos. The others are spares.', five, scriptCard, ''),
      older.length > 0 && part('Earlier spares', 'They are removed after about 10 days, when trends have moved on.', older, scriptCard, ''),
      posted.length > 0 && part('Posted', 'These are on Instagram, and the newer ones on YouTube too.', posted.slice(0, 20), filmCard, '')];
  },

  calendar() {
    const first = addDays(now().day, week * 7), days = Array.from({ length: 7 }, (_, i) => addDays(first, i)), free = freePosts();
    const drop = (day, time) => ({ ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('target'); }, ondragleave: e => e.currentTarget.classList.remove('target'),
      ondrop: e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove('target'); const id = e.dataTransfer.getData('text/plain'); if (!data.queue.some(p => p.id === id)) return; time ? ask({ do: 'schedule', id, day, time }) : chooseTime(id, day); } });
    const place = async (day, time) => {
      const id = await dialog(`${dayName(day)}, ${hour(time)}`, close => h('div', {}, free.length ? h('div', { class: 'grid small' }, free.map(p => h('button', { type: 'button', class: 'cover pickable', onclick: () => close(p.id) }, slide(lookOf(p), 0, ''), h('span', { class: 'name' }, p.topic)))) : h('p', {}, 'No posts are ready to place. Write some in Create.')), { wide: true });
      if (id) ask({ do: 'schedule', id, day, time });
    };
    return [
      h('header', { class: 'head' }, h('div', {}, h('h1', {}, `${new Date(`${first}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })} to ${new Date(`${days[6]}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`), h('p', {}, 'Drag a post to a day, or choose an open time. Open times fill by themselves the evening before.')),
        h('div', { class: 'tools' }, iconButton('Earlier week', 'left', () => { week--; render(); }, { disabled: week <= -3 }), week !== 0 && button('Back to today', () => { week = 0; render(); }), iconButton('Later week', 'right', () => { week++; render(); }, { disabled: week >= 7 }))),
      h('div', { class: 'week' }, days.map(day => {
        const past = day < now().day, list = planned(day), usual = past ? [] : timesFor(data.state, day, conf()), room = Math.max(0, usual.length - list.length);
        const open = data.state.days[day] && day === now().day ? [] : usual.filter(t => !(conf().reel_times ?? []).includes(t) && !list.some(p => p.time === t) && (day > now().day || t > now().time)).slice(0, room);
        const rows = [...list, ...open.map(time => ({ time, open: true }))].sort((a, b) => a.time.localeCompare(b.time));
        return h('section', { class: `col ${past ? 'past' : ''} ${day === now().day ? 'now' : ''}`, ...(!past && drop(day)) }, h('h2', {}, `${DAYS[weekday(day)]} ${+day.slice(8)}`),
          rows.map(r => (r.open ? h('button', { type: 'button', class: 'open', 'aria-label': `Choose a post for ${dayName(day)} at ${hour(r.time)}`, onclick: () => place(day, r.time), ...drop(day, r.time) }, hour(r.time), icon('plus'))
            : r.kind === 'reel' ? h('a', { class: `event reel-event ${r.state}`, href: '#reels' }, h('time', {}, hour(r.time)), h('span', {}, r.reel ? r.topic : 'Reel'))
            : h('a', { class: `event ${series(post(r.id).series).theme} ${r.state}`, href: `#edit/${r.id}`, draggable: r.state === 'waiting', ondragstart: e => e.dataTransfer.setData('text/plain', r.id) }, h('time', {}, hour(r.time)), h('span', {}, post(r.id).topic), r.state === 'posted' ? h('small', {}, 'Posted') : r.needsOk && h('small', {}, 'Needs your ok')))),
          !rows.length && h('p', { class: 'hint' }, past ? 'No posts' : usual.length || data.state.days[day] ? 'All set' : 'Day off'));
      })),
      h('section', {}, h('h2', {}, 'Ready to place'), free.length ? h('div', { class: 'grid small' }, free.map(p => cover(p, h('div', { class: 'acts' }, button('Schedule', () => chooseTime(p.id)))))) : h('div', { class: 'empty' }, h('p', {}, 'Every finished post already has a time.'), button('Write more', () => go('create'), { icon: 'create' }))),
    ];
  },

  library() {
    const shelves = { queue: 'Waiting', posted: 'Posted', skipped: 'Skipped' }, results = h('div', {});
    const show = () => {
      const words = search.toLowerCase(), list = data[shelf].filter(p => `${p.topic} ${series(p.series).name}`.toLowerCase().includes(words));
      results.replaceChildren(list.length ? h('div', { class: 'grid' }, list.map(p => {
        const slot = shelf === 'queue' && slotOf(p.id);
        return cover(p, h('div', { class: 'acts' }, shelf === 'queue' ? [h('span', { class: 'state' }, slot ? `${dayName(slot.day)}, ${hour(slot.time)}` : 'No time set'), button('Post now', () => postNow(p.id), { icon: 'send', disabled: data.state.now.includes(p.id) }), moreFor(p)]
          : shelf === 'posted' ? [h('span', { class: 'state' }, `Posted ${ago(p.posted)}`), p.link && h('a', { class: 'btn', href: p.link, target: '_blank', rel: 'noopener' }, 'See on Instagram'), p.images && button('Pictures', () => pictures(p))] : button('Bring back', () => ask({ do: 'restore', id: p.id }), { icon: 'undo' })));
      })) : h('div', { class: 'empty' }, h('p', {}, search ? `Nothing matches "${search}".` : shelf === 'queue' ? 'No posts are waiting. Write some, and they will appear here.' : shelf === 'posted' ? 'Posts appear here once they are on Instagram.' : 'Posts you skip are kept here.'), !search && shelf === 'queue' && button('Write posts', () => go('create'), { icon: 'create', kind: 'main' })));
    };
    show();
    return [
      h('header', { class: 'head' }, h('h1', {}, 'Library'), h('input', { type: 'search', 'aria-label': 'Search posts', placeholder: 'Search posts', value: search, oninput: e => { search = e.target.value; show(); } })),
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Which posts' }, Object.entries(shelves).map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(k === shelf), onclick: () => { shelf = k; render(); } }, `${n} `, h('span', {}, k === 'posted' ? data.postedCount : data[k].length)))),
      results,
    ];
  },

  settings() {
    const c = conf();
    form ??= { times: [...(needsOk(data.state, now().day, { ...c, approval: 'first_days' }) ? c.first_times : c.times)], off: [...(c.days_off ?? [])], approval: c.approval ?? 'first_days', hidden: data.settings.series.filter(s => s.off).map(s => s.id) };
    const f = form, spread = n => Array.from({ length: n }, (_, i) => HOURS[n === 1 ? 14 : Math.round(2 + (i * 12) / (n - 1))]);
    const set = n => { f.times = spread(n); render(); };
    const choice = (v, title, text) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'approval', value: v, checked: f.approval === v, onchange: () => { f.approval = v; } }), h('span', {}, h('strong', {}, title), text));
    return [
      h('header', { class: 'head' }, h('h1', {}, 'Settings'), button('Save settings', async () => { if (await ask({ do: 'settings', times: f.times, days_off: f.off, approval: f.approval, series_off: f.hidden })) { form = null; render(); } }, { kind: 'main' })),
      h('section', { class: 'setting' }, h('h2', {}, 'Posts per day'), h('div', {}, h('div', { class: 'stepper' }, iconButton('One fewer', 'down', () => set(f.times.length - 1), { disabled: f.times.length <= 1 }), h('output', { 'aria-live': 'polite' }, f.times.length), iconButton('One more', 'up', () => set(f.times.length + 1), { disabled: f.times.length >= 10 })),
        h('div', { class: 'times' }, f.times.map((t, i) => h('select', { 'aria-label': `Time of post ${i + 1}`, onchange: e => { f.times[i] = e.target.value; f.times.sort(); render(); } }, HOURS.filter(x => x === t || !f.times.includes(x)).map(x => h('option', { value: x, ...(x === t && { selected: true }) }, hour(x)))))),
        h('p', { class: 'hint' }, 'India time. Changes apply to days that do not have a list yet.'),
        h('p', { class: 'hint' }, 'The middle one of every three is a Reel, so Reels stay in the centre column of your profile.'),
        f.times.length > 6 && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, 'More than 6 a day is a lot for a new account. Instagram may show your posts to fewer people or limit the account, and the free writing limits may run out.')))),
      h('section', { class: 'setting' }, h('h2', {}, 'Posting days'), h('div', { class: 'chips' }, [1, 2, 3, 4, 5, 6, 0].map(d => h('label', {}, h('input', { type: 'checkbox', checked: !f.off.includes(d), onchange: e => { f.off = e.target.checked ? f.off.filter(x => x !== d) : [...f.off, d]; } }), h('span', {}, DAYS[d]))))),
      h('section', { class: 'setting' }, h('h2', {}, 'Your ok'), h('div', {}, choice('first_days', 'Only in the first week', 'After that, posts go out by themselves.'), choice('always', 'Every day', 'Nothing goes out until you approve it.'), choice('never', 'Never', 'Posts go out without asking you.'))),
      h('section', { class: 'setting' }, h('h2', {}, 'Series'), h('div', {}, data.settings.series.map(s => h('label', { class: 'choice' }, h('input', { type: 'checkbox', checked: !f.hidden.includes(s.id), onchange: e => { f.hidden = e.target.checked ? f.hidden.filter(x => x !== s.id) : [...f.hidden, s.id]; } }), h('span', {}, h('strong', {}, s.name), s.about))))),
      h('section', { class: 'setting' }, h('h2', {}, 'This device'), h('div', {}, h('p', { class: 'hint' }, 'Your GitHub key is stored only in this browser. Sign out on shared computers.'), button('Sign out', () => { setKey(null); data = null; login(); }))),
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

function render() {
  stale = false;
  const [view, id] = location.hash.slice(1).split('/'), name = VIEWS[view] ? view : view === 'edit' ? 'library' : 'dashboard', area = areaOf(name);
  const e = view === 'edit' && post(id), waiting = e && data.queue.includes(e);
  const y = scrollY, body = e ? editor({ entry: e, lookOf: p => lookOf(e, p), link: e.link, locked: !waiting || !!e.container || data.state.now.includes(id), jobs: data.state.orders.filter(o => o.id === id), onBack: () => (history.length > 1 ? history.back() : go('library')),
    onPostNow: () => postNow(id), onSave: p => ask({ do: 'save', id, post: p }), onAsk: c => ask(c) }) : h('div', {}, screens[name]());
  const p = data.state.paused;
  app.replaceChildren(h('nav', { 'aria-label': 'Main' }, h('a', { class: 'brand', href: '#dashboard' }, h('img', { src: 'icon.png', alt: '', width: 36, height: 36 }), h('span', {}, 'Sketch Studio')),
    h('div', { class: 'areas' }, Object.entries(AREAS).map(([k, [n, views]]) => h('a', { href: `#${Object.keys(views)[0]}`, 'aria-current': k === area ? 'true' : undefined }, n))),
    Object.entries(AREAS).map(([k, [n, views]]) => h('div', { class: `group ${k === area ? 'on' : ''} ${k}` }, k !== 'dashboard' && h('p', {}, n), h('ul', { style: `--n:${Object.keys(views).length}` }, Object.entries(views).map(([v, label]) => h('li', {}, h('a', { href: `#${v}`, 'aria-current': v === name ? 'page' : undefined }, icon(v), h('span', {}, label))))))),
    h('div', { class: `switch ${p || run.off ? 'stopped' : ''}` }, h('p', {}, run.off ? 'Switched off on GitHub' : p ? 'Paused' : 'Posting is on'), button(p ? 'Resume' : 'Pause', async () => { if (p || await confirm('Pause posting?', 'Nothing will be written or posted by itself until you resume. "Post now" still works.', 'Pause')) ask({ do: p ? 'resume' : 'pause' }); }, { icon: p ? 'play' : 'pause' }))),
  h('main', { id: 'main', class: name }, bar, body));
  document.title = `${e ? e.topic : VIEWS[name]} | Sketch Studio`;
  status(); scrollTo(0, y);
}

function login(problem) {
  const box = h('input', { id: 'key', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_…' }), error = h('p', { class: 'error', role: 'alert' }, problem ?? '');
  app.replaceChildren(h('main', { class: 'login' }, h('img', { src: 'icon.png', alt: '', width: 72, height: 72 }), h('h1', {}, 'Sketch Studio'), h('p', {}, 'Connect this browser to your posts. You do this once on each device.'),
    h('ol', {}, h('li', {}, h('a', { class: 'btn main', href: keyLink, target: '_blank', rel: 'noopener' }, 'Make a key on GitHub', icon('out'))), h('li', {}, 'Under ', h('strong', {}, 'Repository access'), ', choose ', h('strong', {}, 'Only select repositories'), ' and pick ', h('strong', {}, REPO), ' and ', h('strong', {}, SITE_REPO), '.'), h('li', {}, 'Choose ', h('strong', {}, 'Generate token'), ', copy it and paste it here.')),
    h('form', { onsubmit: async e => {
      e.preventDefault(); const b = e.target.querySelector('button'); if (!box.value.trim()) return box.focus();
      b.disabled = true; error.textContent = ''; setKey(box.value.trim());
      try { await refresh(); render(); } catch (x) { setKey(null); error.textContent = x.message; b.disabled = false; }
    } }, h('label', { for: 'key' }, 'Your key'), box, error, h('button', { type: 'submit', class: 'btn main' }, 'Connect')),
    h('p', { class: 'hint' }, `The key can read ${REPO} and ${SITE_REPO}, and start their automatic jobs. It can't change your code or see your Instagram login. It stays in this browser.`)));
}

addEventListener('hashchange', () => { if (data && getKey()) { form = null; render(); scrollTo(0, 0); } });
(async () => {
  if (!getKey()) login();
  else {
    try { await refresh(); render(); }
    catch (e) { if (e instanceof KeyError) fail(e); else app.replaceChildren(h('main', { class: 'login' }, h('h1', {}, 'Can\'t open your posts'), h('p', {}, e.message), button('Try again', () => location.reload(), { kind: 'main' }))); }
  }
  setTimeout(watch, 8000);
})();
