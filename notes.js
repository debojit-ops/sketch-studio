// The notes of the fact check, sorted for the owner: what is wrong, what is simplified or not proven, and what is right although its exact line was not found. Pure, so it can be tested.
const SERIOUS = ['mistake', 'missing_warning', 'wrong'], LABELS = { partly: 'Simplified', unconfirmed: 'Not proven', wrong: 'Wrong', mistake: 'Wrong', missing_warning: 'Warning missing', misleading: 'Can mislead', confirmed: 'Right' };
export function sortNotes(open = []) {
  const out = { wrong: [], look: [], fine: [] };
  for (const o of open) {
    const m = /^(.*?) \((partly|unconfirmed|wrong|confirmed)[^)]*\) ?(.*)$/s.exec(o.problem), kind = o.kind ?? m?.[2], note = { label: LABELS[kind] ?? 'Note', text: m ? m[1] : o.problem, more: m ? (kind === 'confirmed' ? 'The checker agrees, only the exact line was not found on the source page.' : m[3]) : '' };
    out[SERIOUS.includes(kind) ? 'wrong' : kind === 'confirmed' ? 'fine' : 'look'].push(note);
  }
  return out;
}
/** "1 wrong, 4 to look at, 2 right" */
export const countNotes = n => [n.wrong.length && `${n.wrong.length} wrong`, n.look.length && `${n.look.length} to look at`, n.fine.length && `${n.fine.length} right`].filter(Boolean).join(', ');
