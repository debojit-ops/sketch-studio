// How far a 3D Reel is, and how many minutes are left. The owner's computer reports the step it is at (reels/progress.mjs); this works out the rest. Pure, so it can be tested without a browser.
export const STEPS = [['script', 'Writing the script', 3], ['check', 'Checking the facts', 17], ['voice', 'Recording the voice', 2], ['film', 'Building the 3D scenes', 26], ['draw', 'Drawing the video', 4], ['upload', 'Putting it online', 2]];
const MIN = 60_000, FRESH = 6 * MIN, OFTEN = 0.85;
const long = (p, key) => p?.expect?.[key] > 0 ? p.expect[key] : STEPS.find(s => s[0] === key)[2];
/** Minutes a whole Reel usually takes, or what is left of it when the first steps are done */
export const usual = (p, done = 0) => STEPS.slice(done).reduce((n, [k]) => n + long(p, k), 0);

/** The computer reported in the last minutes */
export const isLive = (p, now = Date.now()) => !!p?.name && now - Date.parse(p.beat) < FRESH;

/** { kind: 'making' | 'paused' | 'next', percent, left, what, slow } for one film, or null when the computer is not busy with it.
 *  A step that takes longer than usual slows down near its end and never says it is done. */
export function progressOf(p, name, now = Date.now()) {
  if (!p?.name) return null; const live = isLive(p, now), at = live ? Math.max(now, Date.parse(p.beat)) : Date.parse(p.beat), i = STEPS.findIndex(s => s[0] === p.step); if (i < 0) return null;
  const e = long(p, p.step), x = Math.max(0, (at - Date.parse(p.since)) / MIN) / e, part = x < OFTEN ? x : 1 - (1 - OFTEN) * Math.exp(-(x - OFTEN) / 0.4), sum = steps => steps.reduce((n, [k]) => n + long(p, k), 0);
  const left = Math.max(1, Math.round(e * (1 - part) + sum(STEPS.slice(i + 1))));
  if (p.name === name) return { kind: live ? 'making' : 'paused', percent: Math.min(99, Math.max(1, Math.floor((sum(STEPS.slice(0, i)) + e * part) / usual(p) * 100))), left, what: STEPS[i][1], step: i + 1, slow: x > 1.5 };
  const q = (p.queue ?? []).indexOf(name); return q < 0 || !live ? null : { kind: 'next', percent: 0, left: Math.round(left + usual(p) * (q + 1)), what: q ? `Number ${q + 1} in line` : 'Next in line' };
}
/** "35 minutes", "1 hour 20 minutes" */
export const spell = m => { const h = Math.floor(m / 60), r = m % 60, n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`; return [h && n(h, 'hour'), (r || !h) && n(r, 'minute')].filter(Boolean).join(' '); };
