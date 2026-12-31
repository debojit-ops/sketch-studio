// Closes the gaps between cards of different heights: each card moves up under the shortest column, in the same reading order. It follows by itself when a card opens, a text changes or the window gets another size.
// Without it, or with one column, the lists are an ordinary grid.
const LISTS = '.reel-list, .ideas', ROW = 4; // rows of 4 px: fine enough to look even, and far from the number of rows a browser allows

/** How many rows a card takes, with the gap below it */
export const rowsFor = (height, gap, row = ROW) => Math.max(1, Math.ceil((height + gap) / row));

function pack(list) {
  const style = getComputedStyle(list), gap = parseFloat(style.columnGap) || 0, many = style.gridTemplateColumns.split(' ').length > 1;
  const spans = many && [...list.children].map(c => rowsFor(c.getBoundingClientRect().height, gap));
  list.classList.toggle('packed', many); [...list.children].forEach((c, i) => { const v = many ? `span ${spans[i]}` : ''; if (c.style.gridRowEnd !== v) c.style.gridRowEnd = v; });
}

export function keepPacked(root) {
  const known = new WeakSet(), sizes = new ResizeObserver(entries => { for (const l of new Set(entries.map(e => (e.target.matches(LISTS) ? e.target : e.target.parentElement)))) if (l?.isConnected) pack(l); });
  const look = () => { for (const l of root.querySelectorAll(LISTS)) { let fresh = !known.has(l); for (const x of [l, ...l.children]) if (!known.has(x)) { known.add(x); sizes.observe(x); fresh = true; } if (fresh) pack(l); } };
  new MutationObserver(look).observe(root, { childList: true, subtree: true }); look();
}
