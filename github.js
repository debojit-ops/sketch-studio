// Reads the private repo and sends messages to the scheduler. The key only needs: Contents read, Issues write, Actions read.
export const OWNER = 'debojit-ops', REPO = 'cs-sketch-notes';
const API = location.hostname === 'localhost' ? '/fake' : 'https://api.github.com';
const KEY = 'studio-key', TITLE = 'Sketch Studio';
const at = `/repos/${OWNER}/${REPO}`;

export const getKey = () => localStorage.getItem(KEY);
export const setKey = k => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));

// Opens GitHub's form with everything filled in except the repo choice.
export const keyLink = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'Sketch Studio', description: `Website for ${REPO}`, target_name: OWNER, expires_in: '365', contents: 'read', issues: 'write', actions: 'read',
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
  return res.json();
}

async function query(name, text, variables = {}) {
  const { data, errors } = await call('/graphql', { method: 'POST', body: { operationName: name, query: text, variables } });
  if (!data?.repository) throw new KeyError(`This key can't open ${REPO}. Make a new one and choose only that repository.`);
  if (errors?.length) throw new Error('GitHub sent an incomplete answer. Try again in a minute.');
  return data.repository;
}

const BLOB = '... on Blob { text }', REPO_ARGS = `repository(owner: "${OWNER}", name: "${REPO}")`;
const json = (o, fallback = null) => (o?.text ? JSON.parse(o.text) : fallback);
const folder = dir => `${dir}: object(expression: "main:${dir}") { ... on Tree { entries { name object { ... on Tree { entries { name object { ${BLOB} } } } } } } }`;
const posts = tree => (tree?.entries ?? []).flatMap(d => {
  const file = d.object?.entries?.find(f => f.name === 'post.json');
  return file ? [{ id: d.name, ...json(file.object) }] : [];
});

export async function load() {
  const r = await query('Load', `query Load { ${REPO_ARGS} {
    ${folder('queue')} ${folder('skipped')}
    posted: object(expression: "main:posted") { ... on Tree { entries { name } } }
    schedule: object(expression: "main:schedule.json") { ${BLOB} }
    settings: object(expression: "main:settings.json") { ${BLOB} }
    plan: object(expression: "main:topic-plan.json") { ${BLOB} }
  } }`);
  // Only the newest posted ones are read in full, so this stays quick after years of posts.
  const day = n => n.match(/\d{4}-\d\d-\d\d/)?.[0] ?? '';
  const names = (r.posted?.entries ?? []).map(e => e.name).filter(n => /^[\w-]+$/.test(n)).sort((a, b) => day(b).localeCompare(day(a)));
  const recent = names.slice(0, 40);
  const done = recent.length ? await query('Posted', `query Posted { ${REPO_ARGS} { ${recent.map((n, i) => `p${i}: object(expression: "main:posted/${n}/post.json") { ${BLOB} }`).join(' ')} } }`) : {};
  return {
    queue: posts(r.queue), skipped: posts(r.skipped), postedCount: names.length,
    posted: recent.map((id, i) => ({ id, ...json(done[`p${i}`], {}) })).filter(p => p.post).sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? '')),
    state: { paused: false, seen: 0, days: {}, now: [], pinned: [], orders: [], activity: [], ...json(r.schedule, {}) },
    settings: json(r.settings), plan: json(r.plan),
  };
}

export const loadState = async () => json((await query('Tick', `query Tick { ${REPO_ARGS} { schedule: object(expression: "main:schedule.json") { ${BLOB} } } }`)).schedule, {});

let inbox;
export async function send(commands) {
  inbox ??= (await call(`${at}/issues?state=open&creator=${OWNER}&per_page=100`)).find(i => i.title === TITLE)?.number
    ?? (await call(`${at}/issues`, { method: 'POST', body: { title: TITLE, body: 'The website sends its requests here. Keep this issue open.' } })).number;
  return (await call(`${at}/issues/${inbox}/comments`, { method: 'POST', body: { body: `studio\n~~~~json\n${JSON.stringify(commands)}\n~~~~` } })).id;
}

const STEPS = { draw: 'drawing slides', post: 'posting to Instagram', 'posts you asked': 'writing your posts', 'tomorrow': 'preparing tomorrow\'s posts', 'get ': 'getting ready', check: 'reading your request' };
const plainStep = s => Object.entries(STEPS).reverse().find(([k]) => s?.toLowerCase().includes(k))?.[1] ?? 'starting up';

// What GitHub is doing right now: { busy, step, off, failed, url, since }
export async function working() {
  const { workflow_runs: runs } = await call(`${at}/actions/workflows/daily.yml/runs?per_page=8`);
  const live = runs.find(r => r.status === 'in_progress') ?? runs.find(r => r.status !== 'completed');
  const last = runs.find(r => r.status === 'completed');
  const base = { off: last?.conclusion === 'skipped', failed: last?.conclusion === 'failure', url: (live ?? last)?.html_url, last: last?.updated_at };
  if (!live) return { ...base, busy: false };
  const { jobs } = await call(`${at}/actions/runs/${live.id}/jobs`);
  return { ...base, busy: true, step: plainStep(jobs[0]?.steps?.find(s => s.status === 'in_progress')?.name), since: live.run_started_at };
}
