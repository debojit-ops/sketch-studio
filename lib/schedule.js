// The schedule's decisions: what is due, which posts go out tomorrow, and what a reply means. No network or files here.
// State: { started, paused, seen, requests: [title], days: { "2026-12-20": { issue, needsOk, posts: [{ n, time, id, topic, state, ok }] } },
//   now: [id] to post at once, pinned: [{ id, day, time }] for days without a list yet, orders: writing jobs, activity: [{ at, text, ok }] }

export const newState = () => ({ started: null, paused: false, seen: 0, requests: [], days: {}, now: [], pinned: [], orders: [], reels: [], activity: [] });

export function clock(now, timezone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

// The first days go slower and wait for the owner's ok.
const learning = (state, day, conf) => day < addDays(state.started ?? day, conf.first_days);
export const needsOk = (state, day, conf) => (conf.approval === 'always' ? true : conf.approval === 'never' ? false : learning(state, day, conf));
export const weekday = day => new Date(`${day}T00:00:00Z`).getUTCDay();
export const timesFor = (state, day, conf) => (conf.days_off?.includes(weekday(day)) ? [] : learning(state, day, conf) ? conf.first_times : conf.times);
// The middle one of every three times is for a Reel, so Reels stay in the centre column of the profile.
export const centreTimes = times => [...times].sort().filter((_, i, all) => i % 3 === 1 && i + 1 < all.length);
// n of the times for Reels, spread out and never the first, so the day opens with a post, unless there are exactly as many times as Reels: 5 times and 3 Reels give the 2nd, 4th and 5th.
export const reelTimes = (times, n) => { const all = [...times].sort(); if (n === all.length) return all; const k = Math.min(n, all.length - 1); return k > 0 ? [...new Set(Array.from({ length: k }, (_, i) => all[Math.round((i + 1) * all.length / (k + 1))] ?? all.at(-1)))] : []; };
/** The neat profile: every three posts go out as a tech post, a Reel and a meme. The newest is top left on Instagram, so memes are the left column, Reels the middle, tech the right. */
export const rowTimes = times => { const all = [...times].sort(), nth = k => all.filter((_, i) => i % 3 === k); return all.length % 3 ? null : { reel_times: nth(1), meme_times: nth(2) }; };
// After Instagram limits the account, nothing is sent until hold.day hold.time (India), so retries can't make it worse.
export const held = (state, { day, time }) => !!state.hold && `${day} ${time}` < `${state.hold.day} ${state.hold.time}`;
export const sameDayPlan = plan => { plan.posts.sort((a, b) => a.time.localeCompare(b.time)); return plan; };

// The earliest post that should be out by now. One at a time, so late ones never arrive as a burst.
export function duePost(state, { day, time }) {
  if (state.paused || held(state, { day, time })) return null;
  const today = state.days[day];
  return today?.posts.find(p => p.state === 'waiting' && p.time <= time && (p.ok || !today.needsOk)) ?? null;
}

// Minutes from one moment in India to another. Both are { day, time }.
export const minutesTo = (from, to) => Math.round((Date.parse(`${to.day}T${to.time}:00Z`) - Date.parse(`${from.day}T${from.time}:00Z`)) / 60_000);
/** Reels the owner gave a time of their own: state.reels holds { name, day, time }. Earliest first. */
export const timedReels = state => (state.reels ?? []).filter(r => r.time).sort((a, b) => `${a.day} ${a.time}`.localeCompare(`${b.day} ${b.time}`));
/** Timed Reels whose time has come. */
export const timedDue = (state, at) => (state.paused || held(state, at) ? [] : timedReels(state).filter(r => minutesTo(r, at) >= 0));
/** When the next run is needed, in milliseconds, or null: the timer (timer/worker.mjs) rings then. soon = something is being made and must be looked at again in some minutes. */
export function nextWake(state, at, now, { soon = false } = {}) {
  const inMinutes = [];
  if (!state.paused && !held(state, at)) {
    const posts = [at.day, addDays(at.day, 1)].flatMap(day => (state.days[day]?.posts ?? []).filter(p => p.state === 'waiting' && (p.ok || !state.days[day].needsOk)).map(p => ({ day, time: p.time })));
    inMinutes.push(...[...posts, ...timedReels(state)].map(x => minutesTo(at, x)).filter(m => m > 0 && m < 23 * 60));
    if (timedDue(state, at).length > 1) inMinutes.push(10); // one at a time, so late ones never arrive as a burst
  }
  if (!state.paused && !held(state, at) && (state.days[at.day]?.posts ?? []).filter(p => p.state === 'waiting' && p.time <= at.time && (p.ok || !state.days[at.day].needsOk)).length > 1) inMinutes.push(10); // this run takes the first, the next one follows soon and in order
  if (soon) inMinutes.push(6);
  return inMinutes.length ? (Math.floor(now / 60_000) + Math.min(...inMinutes)) * 60_000 : null;
}

// The day that still needs its posts chosen: tomorrow in the evening, or today if last evening's run was missed.
export function dayToPrepare(state, { day, time }, conf) {
  if (state.paused) return null;
  const next = addDays(day, 1), wanted = d => timesFor(state, d, conf).length || state.pinned.some(p => p.day === d);
  if (time >= conf.preview_from) return state.days[next] || !wanted(next) ? null : next;
  if (!state.started || day < state.started || state.days[day]) return null;
  const last = [...timesFor(state, day, conf), ...state.pinned.filter(p => p.day === day).map(p => p.time)].sort().at(-1);
  return last && time < last ? day : null;
}

// Posts the owner asked for first, then one from each series, starting with the series that has waited longest.
// groups: [{ ids, n }] shares the day out, such as two interview posts for every fun one. Without it, every series counts the same.
export function choosePosts(waiting, posted, count, taken = [], groups = []) {
  const left = waiting.filter(p => !taken.includes(p.id)), picked = [];
  const last = id => posted.filter(p => p.series === id).map(p => p.posted ?? '').sort().at(-1) ?? '';
  const uses = p => picked.filter(x => x.series === p.series).length;
  const total = groups.reduce((n, g) => n + g.n, 0), groupOf = p => groups.find(g => g.ids.includes(p.series));
  const owed = p => { const g = groupOf(p); return g ? g.n * count / total - picked.filter(x => g.ids.includes(x.series)).length : 0; };
  const take = p => { picked.push(p); left.splice(left.indexOf(p), 1); };
  // Asked-for posts go first, but only one per series a day, so a batch of them is spread over several days.
  for (const p of left.filter(p => p.requested).filter((p, i, all) => all.findIndex(q => q.series === p.series) === i).slice(0, count)) take(p);
  while (picked.length < count && left.length)
    take([...left].sort((a, b) => owed(b) - owed(a) || uses(a) - uses(b) || last(a.series).localeCompare(last(b.series)) || a.created.localeCompare(b.created))[0]);
  return picked;
}

// Posts already promised to today or later
export const takenIds = (state, day) => [...state.now, ...state.pinned.map(p => p.id), ...Object.entries(state.days).filter(([d]) => d >= day).flatMap(([, d]) => d.posts.map(p => p.id))];

// Turns settings.schedule.mix into groups of series
export const groupsOf = ({ schedule: { mix }, series }) => Object.entries(mix ?? {}).map(([k, n]) => ({ n, ids: series.filter(s => s.id === k || s.group === k).map(s => s.id) })).filter(g => g.ids.length);

export function seriesFor(title) {
  if (/\b(resume|résumé|cv|cover letter|linkedin|github profile|portfolio|hr (round|questions?)|tell me about yourself|internship)\b/i.test(title)) return 'career';
  if (/\b(vs|versus)\b/i.test(title)) return 'vs';
  if (/^(let'?s understand|what is|what are)\b/i.test(title)) return 'understand';
  return /^how\b/i.test(title) ? 'how' : 'wonder';
}

// Email replies can carry the quoted original and a signature, so only whole lines that are commands count.
export function readCommands(body) {
  const found = [];
  for (const raw of String(body ?? '').split(/\r?\n/)) {
    const line = raw.trim().replace(/[.!]+$/, '');
    if (/^(>|--$|On .+ wrote:$)/.test(line)) break;
    const numbers = [...new Set((line.match(/\d+/g) ?? []).map(Number))];
    if (/^(ok|okay)([\s,]+\d+)*$/i.test(line)) found.push({ do: 'ok', numbers });
    else if (/^skip([\s,]+\d+)+$/i.test(line)) found.push({ do: 'skip', numbers });
    else if (/^(pause|resume)$/i.test(line)) found.push({ do: line.toLowerCase() });
    else if (/^topic:\s*\S.{2,119}$/i.test(line)) found.push({ do: 'topic', title: line.replace(/^topic:\s*/i, '') });
  }
  return found;
}

export const HELP = 'I didn\'t understand that. You can reply: `ok`, `ok 1 3`, `skip 3`, `pause`, `resume` or `topic: how UPI works`.';

// Carries out one reply. Returns what to answer, and the ids of posts to take out of the queue.
export function applyReply(state, { issue, body }, { day: today }) {
  const commands = readCommands(body), said = [], skipped = [];
  if (!commands.length) return { answer: HELP, skipped };
  const [date, plan] = Object.entries(state.days).find(([, d]) => d.issue === issue) ?? [];
  for (const c of commands) {
    if (c.do === 'pause') { state.paused = true; said.push('Paused. Nothing more will be posted until you reply `resume`.'); }
    if (c.do === 'resume') { state.paused = false; said.push('Running again.'); }
    if (c.do === 'topic') {
      state.requests.push(c.title);
      said.push(`Noted: "${c.title}". I'll try to write it in the next evening run. If it has to be dropped, that evening's email will say why.`);
    }
    if (c.do !== 'ok' && c.do !== 'skip') continue;
    if (!plan || date < today) { said.push(`\`${c.do}\` only works on the newest list of posts.`); continue; }
    const wanted = plan.posts.filter(p => p.kind !== 'reel').filter(p => !c.numbers.length || c.numbers.includes(p.n));
    const unknown = c.numbers.filter(n => !plan.posts.some(p => p.n === n));
    const open = wanted.filter(p => p.state === 'waiting');
    if (unknown.length) said.push(`There is no post ${unknown.join(' or ')} on this list.`);
    if (c.numbers.length) for (const p of wanted.filter(p => p.state !== 'waiting')) said.push(`Post ${p.n} was already ${p.state}.`);
    for (const p of open) {
      if (c.do === 'ok') p.ok = true; else { p.state = 'skipped'; skipped.push(p.id); }
    }
    if (open.length) said.push(`${c.do === 'ok' ? 'Approved' : 'Skipped'}: ${open.map(p => `${p.n}. ${p.topic} (${p.time})`).join('; ')}.`);
    else if (!c.numbers.length) said.push('Nothing on this list is still waiting.');
  }
  return { answer: said.join('\n'), skipped };
}

// The evening email. A zero-width space after # stops GitHub turning hashtags into links.
export function previewText({ owner, posts, plan, ready, notes = [] }) {
  const ask = plan.needsOk
    ? '**Nothing goes out until you reply `ok`.** To approve only some, reply `ok 1 3`.'
    : 'These go out by themselves. No reply needed.';
  const caption = s => s.replace(/#(\w)/g, '#\u200b$1').split('\n').map(l => `> ${l}`).join('\n');
  const shown = posts.map((p, i) => `## ${plan.posts[i].n}. ${p.topic}\n${plan.posts[i].time} India time\n\n![All slides of post ${plan.posts[i].n}](${p.sheet})\n\n${caption(p.caption)}`);
  return [`@${owner} ${ask}`, 'Other replies: `skip 3`, `pause`, `resume`, `topic: how UPI works`.', ...notes.map(n => `⚠️ ${n}`), ...shown,
    `---\n${ready} more ${ready === 1 ? 'post is' : 'posts are'} ready after these.`].join('\n\n');
}
