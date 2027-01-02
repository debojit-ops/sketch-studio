// Reads the private repo and sends messages to the scheduler. The key only needs: Contents read, Issues write, Actions write (to start the website).
import { turnOf } from './nights.js';
export const OWNER = 'debojit-ops', REPO = 'cs-sketch-notes', SITE_REPO = 'techinsketches';
const API = location.hostname === 'localhost' ? '/fake' : 'https://api.github.com';
const KEY = 'studio-key', TITLE = 'Sketch Studio';
const at = `/repos/${OWNER}/${REPO}`;

export const getKey = () => localStorage.getItem(KEY);
export const setKey = k => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));

// Opens GitHub's form with everything filled in except the repo choice.
export const keyLink = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'Sketch Studio', description: `Website for ${REPO}`, target_name: OWNER, expires_in: '365', contents: 'read', issues: 'write', actions: 'write',
})}`;

export class KeyError extends Error {}

async function call(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(API + path, { method, cache: 'no-store', ...(body && { body: JSON.stringify(body) }),
      headers: { Authorization: `Bearer ${getKey()}`, Accept: 'application/vnd.github+json', ...(body && { 'Content-Type': 'application/json' }) } });
  } catch { throw new Error('Can\'t reach GitHub. Check your internet connection and try again.'); }
  if (res.status === 401) throw new KeyError('GitHub did not accept this key. It may have expired. Make a new one.');
  if (res.status === 403 || res.status === 404) throw new KeyError(`This key can't do that. Make a new one and choose only the ${REPO} repository.`);
  if (!res.ok) throw new Error(`GitHub had a problem (${res.status}). Try again in a minute.`);
  return res.status === 204 ? null : res.json();
}

async function query(name, text, variables = {}) {
  const { data, errors } = await call('/graphql', { method: 'POST', body: { operationName: name, query: text, variables } });
  if (!data?.repository) throw new KeyError(`This key can't open ${REPO}. Make a new one and choose only that repository.`);
  if (errors?.length) throw new Error('GitHub sent an incomplete answer. Try again in a minute.');
  return data.repository;
}

const BLOB = '... on Blob { text }', REPO_ARGS = `repository(owner: "${OWNER}", name: "${REPO}")`;
const names2 = tree => (tree?.entries ?? []).map(e => e.name.replace('.json', ''));
// Changes only when the schedule or the finished jobs change. Both loaders must use this, or the page thinks there is always news.
const stampOf = r => `${r.schedule?.text ?? ''}|${names2(r.jobs)}|${r.d3?.oid ?? ''}`;
const json = (o, fallback = null) => (o?.text ? JSON.parse(o.text) : fallback);
const folder = dir => `${dir}: object(expression: "main:${dir}") { ... on Tree { entries { name object { ... on Tree { entries { name object { ${BLOB} } } } } } } }`;
const posts = tree => (tree?.entries ?? []).flatMap(d => {
  const file = d.object?.entries?.find(f => f.name === 'post.json');
  const entry = json(file?.object);
  return entry?.post ? [{ id: d.name, ...entry }] : []; // an unfinished folder is ignored
});

// One entry per Reel script, with its fact check and, later, its video
function reelsOf(r) {
  const files = t => Object.fromEntries((t?.entries ?? []).filter(e => e.name.endsWith('.json')).map(e => [e.name.slice(0, -5), json(e.object)]));
  const made = t => Object.fromEntries((t?.entries ?? []).map(d => [d.name, json(d.object?.entries?.find(f => f.name === 'post.json')?.object)]).filter(([, p]) => p));
  const checks = files(r.checks), ready = made(r.reel_queue), posted = made(r.reel_posted);
  return Object.entries(files(r.stories)).map(([name, story]) => ({ name, story, check: checks[name], video: ready[name], posted: posted[name] }));
}

// A private file, such as a Reel's video, as an address this page can show
const opened = new Map();
export async function openFile(path, type) {
  if (!opened.has(path)) {
    const res = await fetch(`${API}${at}/contents/${path}`, { cache: 'no-store', headers: { Authorization: `Bearer ${getKey()}`, Accept: 'application/vnd.github.raw+json' } });
    if (!res.ok) throw new Error('This file could not be opened. Try again in a minute.');
    opened.set(path, URL.createObjectURL(new Blob([await res.arrayBuffer()], { type })));
  }
  return opened.get(path);
}

// step(n) is told how far it is: 1 when the posts are here, 2 when the published ones are too
export async function load(step = () => {}) {
  const r = await query('Load', `query Load { ${REPO_ARGS} {
    ${folder('queue')} ${folder('skipped')}
    ${['stories', 'checks'].map(d => `${d}: object(expression: "main:reels/${d}") { ... on Tree { entries { name object { ${BLOB} } } } }`).join(' ')}
    ${['queue', 'posted'].map(d => folder(`reels/${d}`).replace(`reels/${d}:`, `reel_${d}:`)).join(' ')}
    posted: object(expression: "main:posted") { ... on Tree { entries { name } } }
    schedule: object(expression: "main:schedule.json") { ${BLOB} }
    settings: object(expression: "main:settings.json") { ${BLOB} }
    plan: object(expression: "main:topic-plan.json") { ${BLOB} }
    stats: object(expression: "main:stats.json") { ${BLOB} }
    usage: object(expression: "main:usage.json") { ${BLOB} }
    films: object(expression: "main:reels/3d/films") { ... on Tree { entries { name object { ${BLOB} } } } }
    ideas: object(expression: "main:reels/3d/ideas.json") { ${BLOB} }
    topics: object(expression: "main:reels/3d/topics") { ... on Tree { entries { name object { ${BLOB} } } } }
    nights: object(expression: "main:reels/3d/nights") { ... on Tree { entries { name object { ${BLOB} } } } }
    removed3d: object(expression: "main:reels/3d/removed.json") { ${BLOB} }
    turns3d: object(expression: "main:reels/3d/turns.json") { ${BLOB} }
    d3: object(expression: "main:reels/3d") { oid }
    progress: object(expression: "progress:progress.json") { ${BLOB} }
    popular: object(expression: "main:reels/references.json") { ${BLOB} }
    picked: object(expression: "main:reels/picked") { ... on Tree { entries { name } } }
    jobs: object(expression: "main:jobs") { ... on Tree { entries { name } } }
  } }`);
  step(1);
  // Only the newest posted ones are read in full, so this stays quick after years of posts.
  const day = n => n.match(/\d{4}-\d\d-\d\d/)?.[0] ?? '';
  const names = (r.posted?.entries ?? []).map(e => e.name).filter(n => /^[\w-]+$/.test(n)).sort((a, b) => day(b).localeCompare(day(a)));
  const recent = names.slice(0, 40);
  const done = recent.length ? await query('Posted', `query Posted { ${REPO_ARGS} { ${recent.map((n, i) => `p${i}: object(expression: "main:posted/${n}/post.json") { ${BLOB} }`).join(' ')} } }`) : {};
  step(2);
  const gone = new Set((json(r.removed3d) ?? []).map(x => x.id));
  return {
    queue: posts(r.queue), skipped: posts(r.skipped), postedCount: names.length,
    posted: recent.map((id, i) => ({ id, ...json(done[`p${i}`], {}) })).filter(p => p.post).sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? '')),
    stamp: stampOf(r), finished: names2(r.jobs), state: { paused: false, seen: 0, days: {}, now: [], pinned: [], orders: [], reels: [], making: [], activity: [], ...json(r.schedule, {}) }, reels: reelsOf(r), films: (r.films?.entries ?? []).map(e => json(e.object)).filter(f => f && f.stage !== 'dropped' && !gone.has(f.name)).map(f => ({ ...f, ...turnOf(json(r.turns3d), f) })), topics: (r.topics?.entries ?? []).map(e => json(e.object)).filter(t => t && !gone.has(t.id)), ideas: (json(r.ideas)?.ideas ?? []).filter(i => !gone.has(i.id)), found: json(r.ideas)?.found, nights: (r.nights?.entries ?? []).map(e => json(e.object)).filter(n => n?.started), progress: json(r.progress),
    settings: json(r.settings), plan: json(r.plan), stats: json(r.stats), usage: json(r.usage), popular: (json(r.popular)?.notes ?? []).map(n => ({ ...n, picked: names2(r.picked).includes(n.id) })),
  };
}

// A quick look: the schedule, and which writing jobs have just finished
export async function loadState() {
  const r = await query('Tick', `query Tick { ${REPO_ARGS} { schedule: object(expression: "main:schedule.json") { ${BLOB} } jobs: object(expression: "main:jobs") { ... on Tree { entries { name } } } d3: object(expression: "main:reels/3d") { oid } progress: object(expression: "progress:progress.json") { ${BLOB} } } }`);
  return { state: json(r.schedule, {}), stamp: stampOf(r), progress: json(r.progress) };
}

// "Check now": one tiny Claude request on GitHub, then the new usage.json. Resolves to the numbers, or null after 4 minutes.
export async function checkUsage(before) {
  await call(`${at}/actions/workflows/usage.yml/dispatches`, { method: 'POST', body: { ref: 'main' } });
  for (const until = Date.now() + 4 * 60_000; Date.now() < until;) {
    await new Promise(r => setTimeout(r, 8000));
    const r = await query('Usage', `query Usage { ${REPO_ARGS} { usage: object(expression: "main:usage.json") { ${BLOB} } } }`).catch(() => null), u = r && json(r.usage);
    if (u && u.checked !== before) return u;
  }
  return null;
}

let inbox;
export async function send(commands) {
  inbox ??= (await call(`${at}/issues?state=open&creator=${OWNER}&per_page=100`)).find(i => i.title === TITLE)?.number
    ?? (await call(`${at}/issues`, { method: 'POST', body: { title: TITLE, body: 'The website sends its requests here. Keep this issue open.' } })).number;
  return (await call(`${at}/issues/${inbox}/comments`, { method: 'POST', body: { body: `studio\n~~~~json\n${JSON.stringify(commands)}\n~~~~` } })).id;
}

const STEPS = { 'get ': 'getting ready', check: 'reading your request', draw: 'drawing slides', 'to instagram': 'sending it to Instagram', 'write posts': 'writing posts', tomorrow: 'preparing tomorrow\'s posts' };
const plainStep = s => Object.entries(STEPS).find(([k]) => s?.toLowerCase().includes(k))?.[1] ?? 'starting up';

// The website is its own project. This starts the same job its timer starts.
const siteJob = `/repos/${OWNER}/${SITE_REPO}/actions/workflows/update.yml`;
export const startWebsite = inputs => call(`${siteJob}/dispatches`, { method: 'POST', body: { ref: 'main', ...(inputs && { inputs }) } });
const SITE_FILES = { control: 'control.json', index: 'index.json', topics: 'topics.json', missed: 'missed.json' };
export async function loadWebsite() {
  const [r, { workflow_runs: runs }] = await Promise.all([
    call('/graphql', { method: 'POST', body: { operationName: 'Website', query: `query Website { repository(owner: "${OWNER}", name: "${SITE_REPO}") { ${Object.entries(SITE_FILES).map(([k, f]) => `${k}: object(expression: "main:content/${f}") { ${BLOB} }`).join(' ')} } }` } }), call(`${siteJob}/runs?per_page=1`)]);
  const d = r.data?.repository; if (!d?.index) throw new Error('The website\'s project could not be read. Check that your Studio key also covers it.');
  return { control: { paused: false, perDay: null, done: [], log: [], ...json(d.control, {}) }, index: json(d.index, []), topics: json(d.topics, []), missed: json(d.missed, {}), run: runs[0] };
}
// Sends requests to the website's job and waits until they are carried out. GitHub drops a waiting run when a newer one comes, so a lost message is sent again.
export async function sendWebsite(commands, wait = 5000) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, studio = JSON.stringify({ id, commands });
  for (let tries = 0; tries < 3; tries++) {
    const from = Date.now() - 5000; await startWebsite({ studio });
    for (const until = Date.now() + 12 * 60_000; Date.now() < until;) {
      await new Promise(r => setTimeout(r, wait));
      const w = await loadWebsite().catch(() => null); if (w?.control.done.includes(id)) return w;
      const { workflow_runs: runs } = await call(`${siteJob}/runs?event=workflow_dispatch&per_page=5`).catch(() => ({ workflow_runs: [] })), mine = runs.filter(r => Date.parse(r.created_at) >= from);
      if (mine.length && mine.every(r => r.status === 'completed') && mine.some(r => r.conclusion === 'cancelled')) break;
    }
  }
  throw new Error('The website did not take the request. Try again in a few minutes.');
}
export const websiteRun = async since => (await call(`${siteJob}/runs?event=workflow_dispatch&per_page=5`)).workflow_runs.find(r => Date.parse(r.created_at) >= since);

// What GitHub is doing right now: { busy, writing, step, off, failed, url }
export async function working() {
  const { workflow_runs: runs } = await call(`${at}/actions/workflows/daily.yml/runs?per_page=8`);
  const live = runs.filter(r => r.status !== 'completed').slice(0, 3), last = runs.find(r => r.status === 'completed' && r.conclusion !== 'cancelled');
  const base = { off: last?.conclusion === 'skipped', failed: last?.conclusion === 'failure', url: last?.html_url };
  if (!live.length) return { ...base, busy: false, writing: false };
  // Clicks and the AI writers run side by side. The status line is about the click, if there is one.
  const jobs = (await Promise.all(live.map(r => call(`${at}/actions/runs/${r.id}/jobs`)))).flatMap(r => r.jobs).filter(j => j.status !== 'completed');
  const writing = jobs.some(j => j.name === 'write'), quick = jobs.find(j => j.name !== 'write' && j.status === 'in_progress') ?? jobs.find(j => j.name !== 'write');
  const now = quick ?? jobs[0];
  return { ...base, url: live[0].html_url, busy: true, writing, step: plainStep(now?.steps?.find(s => s.status === 'in_progress')?.name) };
}
