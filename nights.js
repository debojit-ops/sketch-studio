// What the Studio says about the job on the owner's computer that makes the 3D Reels. It works whenever the computer is on. Pure, so it can be tested without a browser.
const HOUR = 3600_000, LONGEST = 4 * HOUR, QUIET = 36 * HOUR;

/** What the owner decided for one Reel: { paused, now }. "Start now" (the time it was tapped) counts until the Reel is made or has failed after it. turns = reels/3d/turns.json */
export function turnOf(turns, f) {
  const asked = turns?.now?.find(n => n.name === f.name)?.at; return { paused: !!turns?.paused?.includes(f.name), now: asked && !(Date.parse(f.failedAt ?? 0) >= Date.parse(asked)) ? asked : '' };
}

/** { kind: 'working' | 'stopped' | 'missed', at } or null when there is nothing to say. nights = the reports in reels/3d/nights, waiting = whether any Reel waits to be made, beat = when the computer last reported */
export function nightNews(nights, machine, now = Date.now(), waiting = true, beat = 0) {
  if (!machine?.on || machine.where !== 'pc' || !nights?.length) return null;
  const last = nights.reduce((a, b) => (Date.parse(b.started) > Date.parse(a.started) ? b : a)), from = Date.parse(last.started);
  if (!last.ended && beat >= from) return { kind: now - beat < 6 * 60_000 ? 'working' : 'stopped', at: from };
  if (!last.ended && now - from < LONGEST) return { kind: 'working', at: from };
  if (waiting && now - from > QUIET) return { kind: 'missed', at: from };
  return last.ended && !last.problem ? null : { kind: 'stopped', at: from, ...(/disk of your computer is full/.test(last.problem ?? '') && { say: last.problem }) };
}
