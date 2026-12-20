// Small charts for the dashboard, drawn as SVG at their real width. Every one can also be read as a table.
import { h } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, props = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) el.setAttribute(k, v); el.append(...kids.flat().filter(Boolean)); return el; };
const text = (x, y, t, props = {}) => { const el = s('text', { x, y, ...props }); el.textContent = t; return el; };
export const short = n => (n === null || n === undefined ? '–' : n >= 100 && n < 10_000 ? Math.round(n).toLocaleString('en-IN') : n < 10_000 ? Math.round(n * 10) / 10 === Math.round(n) ? Math.round(n).toLocaleString('en-IN') : (Math.round(n * 10) / 10).toLocaleString('en-IN') : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n));
function ticks(max) { const top = Math.max(max, 1), raw = top / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map(k => k * mag).find(k => k >= raw)); const out = []; for (let v = 0; v < top + step; v += step) out.push(v); return out; }

// draw(width) returns { svg, tips: element -> [[value, label]] }. The frame redraws when its width changes.
function frame(draw, { title, sub, legend, head, rows, empty }) {
  const tip = h('div', { class: 'tip', role: 'status', hidden: true }), plot = h('div', { class: 'plot' }, tip);
  const show = (x, y, title2, lines) => { tip.replaceChildren(h('p', {}, title2), ...lines.map(([v, l]) => h('p', {}, h('strong', {}, v), ` ${l}`))); tip.hidden = false; const w = tip.offsetWidth, W = plot.clientWidth; tip.style.left = `${Math.max(0, Math.min(x - w / 2, W - w))}px`; tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`; }, hide = () => { tip.hidden = true; };
  if (!empty) new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (!w || plot.dataset.w === String(w)) return; plot.dataset.w = w; plot.querySelector('svg')?.remove(); plot.prepend(draw(w, show, hide)); }).observe(plot);
  return h('section', { class: 'chart' }, h('header', {}, h('h3', {}, title), sub && h('p', { class: 'hint' }, sub)), legend && h('p', { class: 'legend' }, legend.map(([name, colour]) => h('span', {}, h('i', { style: `background:${colour}` }), name))),
    empty ? h('div', { class: 'empty' }, h('p', {}, empty)) : plot,
    !empty && h('details', {}, h('summary', {}, 'Show as a table'), h('div', { class: 'table' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c)))))))));
}
const H = 220, PAD = { l: 44, r: 14, t: 16, b: 28 };
const grid = (w, t, y) => [...t.map(v => s('line', { x1: PAD.l, x2: w - PAD.r, y1: y(v), y2: y(v), class: v ? 'gridline' : 'baseline' })), ...t.map(v => text(PAD.l - 8, y(v) + 4, short(v), { class: 'tick', 'text-anchor': 'end' }))];

/** points: [{ label, full, value }], oldest first */
export function line({ points, colour, unit, ...rest }) {
  const draw = (w, show, hide) => {
    const lo = Math.min(...points.map(p => p.value)), t = ticks(Math.max(...points.map(p => p.value))), top = t.at(-1), x = i => PAD.l + 8 + (i * (w - PAD.l - PAD.r - 16)) / Math.max(1, points.length - 1), y = v => H - PAD.b - ((H - PAD.t - PAD.b) * v) / top, d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.value)}`).join(' ');
    const hair = s('line', { y1: PAD.t, y2: H - PAD.b, class: 'hair', visibility: 'hidden' }), dot = s('circle', { r: 5, fill: colour, class: 'dot', visibility: 'hidden' }), last = points.length - 1, every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(w / 80))));
    const svg = s('svg', { width: w, height: H, role: 'img', tabindex: 0, 'aria-label': `${rest.title}: from ${short(points[0].value)} to ${short(points[last].value)}` }, grid(w, t, y), s('path', { d: `${d} L${x(last)} ${y(0)} L${x(0)} ${y(0)} Z`, fill: colour, opacity: 0.1 }), s('path', { d, fill: 'none', stroke: colour, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
      s('circle', { cx: x(last), cy: y(points[last].value), r: 5, fill: colour, class: 'dot' }), text(Math.min(x(last), w - PAD.r) - 8, y(points[last].value) - 12, short(points[last].value), { class: 'value', 'text-anchor': 'end' }), points.map((p, i) => (last - i) % every === 0 && text(x(i), H - 8, p.label, { class: 'tick', 'text-anchor': i === last ? 'end' : i ? 'middle' : 'start' })), hair, dot);
    let at = last; const point = i => { at = Math.max(0, Math.min(last, i)); for (const e of [hair, dot]) e.setAttribute('visibility', 'visible'); hair.setAttribute('x1', x(at)); hair.setAttribute('x2', x(at)); dot.setAttribute('cx', x(at)); dot.setAttribute('cy', y(points[at].value)); show(x(at), y(points[at].value), points[at].full, [[short(points[at].value), unit]]); }, off = () => { for (const e of [hair, dot]) e.setAttribute('visibility', 'hidden'); hide(); };
    svg.addEventListener('pointermove', e => point(Math.round(((e.clientX - svg.getBoundingClientRect().left - x(0)) / Math.max(1, x(last) - x(0))) * last))); svg.addEventListener('pointerleave', off); svg.addEventListener('blur', off); svg.addEventListener('focus', () => point(at)); svg.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); point(at + k); } });
    return svg;
  };
  return frame(draw, { ...rest, head: ['Day', unit], rows: [...points].reverse().map(p => [p.full, short(p.value)]) });
}

/** bars: [{ label, full, value, colour, kind, more: [[value, label]], href }], oldest first */
export function columns({ bars, unit, head = ['What', unit], ...rest }) {
  const draw = (w, show, hide) => {
    const t = ticks(Math.max(...bars.map(b => b.value))), top = t.at(-1), slot = (w - PAD.l - PAD.r) / bars.length, bw = Math.min(24, Math.max(3, slot - 2)), y = v => H - PAD.b - ((H - PAD.t - PAD.b) * v) / top, best = bars.reduce((a, b, i) => (b.value > bars[a].value ? i : a), 0), every = Math.max(1, Math.ceil(bars.length / Math.max(2, Math.floor(w / 64))));
    return s('svg', { width: w, height: H, role: 'group', 'aria-label': rest.title }, grid(w, t, y), bars.map((b, i) => {
      const cx = PAD.l + slot * (i + 0.5), hi = Math.max(0, H - PAD.b - y(b.value)), r = Math.min(4, hi, bw / 2), x0 = cx - bw / 2, x1 = cx + bw / 2, yb = H - PAD.b, yt = yb - hi;
      const mark = hi > 0 && s('path', { d: `M${x0} ${yb} V${yt + r} Q${x0} ${yt} ${x0 + r} ${yt} H${x1 - r} Q${x1} ${yt} ${x1} ${yt + r} V${yb} Z`, fill: b.colour, class: 'mark' });
      const hit = s('rect', { x: PAD.l + slot * i, y: PAD.t, width: slot, height: H - PAD.t - PAD.b, fill: 'transparent', tabindex: 0, role: b.href ? 'link' : 'img', 'aria-label': `${b.full}: ${short(b.value)} ${unit}`, class: b.href ? 'hit link' : 'hit' }), on = () => show(cx, yt, b.full, [[short(b.value), unit], ...(b.more ?? [])]);
      for (const e of ['pointerenter', 'focus']) hit.addEventListener(e, on); for (const e of ['pointerleave', 'blur']) hit.addEventListener(e, hide);
      if (b.href) { const open = () => window.open(b.href, '_blank', 'noopener'); hit.addEventListener('click', open); hit.addEventListener('keydown', e => { if (e.key === 'Enter') open(); }); }
      return s('g', {}, mark, i === best && b.value > 0 && text(cx, yt - 6, short(b.value), { class: 'value', 'text-anchor': 'middle' }), (bars.length - 1 - i) % every === 0 && text(cx, H - 8, b.label, { class: 'tick', 'text-anchor': 'middle' }), hit);
    }));
  };
  return frame(draw, { ...rest, head, rows: [...bars].reverse().map(b => [b.full, ...(b.kind ? [b.kind] : []), short(b.value)]) });
}

/** rows2: [{ label, value, note, colour }], best first */
export function rowsChart({ items, unit, ...rest }) {
  const top = Math.max(...items.map(i => i.value), 1);
  return h('section', { class: 'chart' }, h('header', {}, h('h3', {}, rest.title), rest.sub && h('p', { class: 'hint' }, rest.sub)), rest.empty ? h('div', { class: 'empty' }, h('p', {}, rest.empty))
    : h('ul', { class: 'hbars' }, items.map(i => h('li', { title: `${i.label}: ${short(i.value)} ${unit}, ${i.note}` }, h('span', { class: 'name' }, i.label, h('small', {}, i.note)), h('span', { class: 'track' }, h('i', { style: `width:${(i.value / top) * 100}%;background:${i.colour}` })), h('strong', {}, short(i.value))))));
}
