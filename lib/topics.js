// Picks the next topic from the scout's plan, and stops the same topic coming back in different words.

const FILLER = new Set(`a an and are as at be between by can difference do does explained for from get guide how i if in into is it its
make mean means of on or really so that the their this to use used using versus vs what when where which who why with work works you your actually
happen happens python puzzle lets let understand`.split(/\s+/));
const stem = w => (w.length > 5 ? w.replace(/(ing|es|s)$/, '') : w.length === 5 || w.length === 4 ? w.replace(/([^s])s$/, '$1') : w);
export const keywords = title => new Set((title.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9+#]+/g) ?? []).filter(w => !FILLER.has(w)).map(w => (w === 'https' ? w : stem(w))));

export function isRepeat(title, used) {
  const a = keywords(title);
  return used.some(u => {
    const b = keywords(u), shared = [...a].filter(w => b.has(w)).length, small = Math.min(a.size, b.size);
    if (!small) return title.trim().toLowerCase() === u.trim().toLowerCase();
    return shared / (a.size + b.size - shared) >= 0.6 || (small >= 2 && shared === small);
  });
}

const HOT_HOURS = 48; // "Hot right now" only uses a recent plan

// The scout's best unused pick, then the saved topics. Null means nothing suitable.
export function nextTopic(series, { plan, seeds, used, now = Date.now() }) {
  const hot = series.id === 'hot', fresh = plan && now - Date.parse(plan.madeAt) < HOT_HOURS * 3600_000;
  const picks = hot && !fresh ? [] : plan?.picks?.[series.id] ?? [];
  const topic = picks.find(t => !isRepeat(t.title, used)) ?? (seeds[series.id] ?? []).find(t => !isRepeat(t.title, used));
  return topic ? { level: series.levels[0], ...topic } : null;
}
