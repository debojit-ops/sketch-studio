// What the Studio says about the night job on the owner's computer. Pure, so it can be tested without a browser.
const HOUR = 3600_000, DAY = 24 * HOUR, INDIA = 5.5 * HOUR, GRACE = HOUR / 2, LONGEST = 9 * HOUR;

/** The newest starting time ("20:00", in India) that is at least half an hour ago */
const lastDue = (now, start = '20:00') => { const [h, m] = start.split(':').map(Number), s = h * HOUR + m * 60_000, t = now - GRACE + INDIA - s; return t - (((t % DAY) + DAY) % DAY) - INDIA + s; };

/** { kind: 'working' | 'stopped' | 'missed', at } or null when there is nothing to say. nights = the reports in reels/3d/nights */
export function nightNews(nights, machine, now = Date.now()) {
  if (!machine?.on || machine.where !== 'pc' || !nights?.length) return null;
  const last = nights.reduce((a, b) => (Date.parse(b.started) > Date.parse(a.started) ? b : a)), from = Date.parse(last.started), due = lastDue(now, machine.start);
  if (!last.ended && now - from < LONGEST) return { kind: 'working', at: from };
  if (from < due) return { kind: 'missed', at: due };
  return last.ended && !last.problem ? null : { kind: 'stopped', at: from };
}
