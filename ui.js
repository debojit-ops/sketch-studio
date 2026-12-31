// Small building blocks: elements, icons, dialogs, messages and drawn slides.

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'draggable') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return el;
}

// Drawn on a 24px grid with one 1.8px round stroke.
const ICONS = {
  today: 'M4 12h16M4 6h16M4 18h10', create: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  library: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  resume: 'M5 5v14M10 5v14l10-7z', machine: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', reels: 'M5 4h14v16H5zM10 9l5 3-5 3z', dashboard: 'M4 20V10M10 20V4M16 20v-7M22 20H2', site: 'M12 3a9 9 0 100 18 9 9 0 000-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', lessons: 'M4 5h7a1 1 0 011 1v14a1 1 0 00-1-1H4zM20 5h-7a1 1 0 00-1 1v14a1 1 0 011-1h7z', topics: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', send: 'M4 12l16-8-6 16-3-7zM11 13l9-9', pause: 'M8 5v14M16 5v14', play: 'M7 5l12 7-12 7z', more: 'M5 11.2v1.6M12 11.2v1.6M19 11.2v1.6M4.2 12h1.6M11.2 12h1.6M18.2 12h1.6',
  left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 13l4 4L19 7', alert: 'M12 4l9 16H3zM12 10v4M12 17h.01', undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', out: 'M14 5h5v5M19 5l-9 9M17 14v5H5V7h5',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name]); s.append(p);
  return s;
}

export const button = (text, onclick, { kind = '', icon: i, ...rest } = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...rest }, i && icon(i), text && h('span', {}, text));
export const iconButton = (label, i, onclick, rest = {}) => h('button', { type: 'button', class: 'btn quiet square', 'aria-label': label, title: label, onclick, ...rest }, icon(i));

export function toast(text, ok = true, link, linkText = 'See details') {
  const el = h('div', { class: `toast ${ok ? '' : 'bad'}` }, icon(ok ? 'check' : 'alert'), h('p', {}, text, link && [' ', h('a', { href: link, target: '_blank', rel: 'noopener' }, linkText)]),
    iconButton('Close message', 'close', () => el.remove()));
  const box = document.getElementById('toasts');
  box.querySelectorAll('.toast:not(.bad)').forEach(x => x.remove()); // only problems stay until they are read
  box.querySelectorAll('.toast').forEach(x => { if (x.dataset.text === text) x.remove(); }); el.dataset.text = text; // the same message is shown once
  box.append(el);
  setTimeout(() => el.remove(), ok ? 6000 : 15000);
}

// Shows a dialog. build(close) returns its contents; resolves with whatever close() was given.
export function dialog(title, build, { wide, sheet } = {}) {
  return new Promise(resolve => {
    const d = h('dialog', { class: wide ? 'wide' : sheet ? 'from-below' : '', 'aria-label': title });
    const close = value => { d.returnValue = ''; d.close(); d.remove(); resolve(value); };
    d.addEventListener('cancel', e => { e.preventDefault(); close(); });
    d.addEventListener('click', e => { if (e.target === d) close(); });
    d.append(h('div', { class: 'dialog-body' }, h('header', {}, h('h2', {}, title), iconButton('Close', 'close', () => close())), build(close)));
    document.body.append(d);
    d.showModal();
  });
}
export const confirm = (title, text, yes, kind = 'main') => dialog(title, close => [h('p', {}, text), h('footer', {}, button('Cancel', () => close()), button(yes, () => close(true), { kind }))].flat().reduce((f, x) => (f.append(x), f), h('div')));

// A "More" menu. items: [[label, action], ...]
export function menu(label, items) {
  const list = h('div', { class: 'menu', role: 'menu', popover: 'auto' }, items.filter(Boolean).map(([text, go, kind]) =>
    h('button', { type: 'button', role: 'menuitem', class: kind, onclick: () => { list.hidePopover(); go(); } }, text)));
  const b = iconButton(label, 'more', () => {
    list.showPopover();
    const r = b.getBoundingClientRect(), m = list.getBoundingClientRect();
    list.style.left = `${Math.max(8, Math.min(r.right - m.width, innerWidth - m.width - 8))}px`;
    list.style.top = `${r.bottom + m.height + 6 > innerHeight ? Math.max(8, r.top - m.height - 4) : r.bottom + 4}px`;
    list.querySelector('button')?.focus();
  }, { 'aria-haspopup': 'menu' });
  list.addEventListener('keydown', e => {
    const all = [...list.children], i = all.indexOf(document.activeElement), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); all[(i + step + all.length) % all.length].focus(); }
  });
  return h('span', { class: 'menu-holder' }, b, list);
}

// A row of filter buttons with counts. options: [[value, text, count], ...]. set() gets the chosen value.
export function pills(label, options, value, set, kind = 'pills') {
  const all = options.map(([v, text, n]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: e => { for (const b of all) b.setAttribute('aria-pressed', String(b === e.currentTarget)); set(v); } }, text, n !== undefined && h('span', {}, ` ${n}`)));
  const row = h('div', { class: kind, role: 'group', 'aria-label': label }, all);
  requestAnimationFrame(() => { const on = all.find(b => b.getAttribute('aria-pressed') === 'true'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - 24; });
  return row;
}

// A long list, a part at a time. How far it was opened is remembered under key.
const far = new Map(), PART = 20;
export function longList(key, items, row, attrs, part = PART) {
  const list = h('ul', attrs), more = button('', () => { const from = far.get(key) ?? part; far.set(key, from + PART); draw(); list.children[from]?.querySelector('a, button')?.focus(); }, { kind: 'more' });
  const draw = () => { const n = far.get(key) ?? part; list.append(...items.slice(list.children.length, n).map(row)); more.hidden = n >= items.length; more.querySelector('span').textContent = `Show ${Math.min(PART, items.length - n)} more of ${items.length - n}`; };
  more.append(h('span', {})); draw();
  return [list, more];
}

// ---- drawn slides ----
let engine;
export const ready = new Promise(resolve => {
  const frame = document.getElementById('drawer');
  const start = async () => {
    const w = frame.contentWindow;
    if (!w.renderSlide || !w.drawLayout) return;
    await Promise.all(['400 20px Hand', '700 20px Hand', '500 20px Code'].flatMap(f => [w.document.fonts.load(f), document.fonts.load(f)]));
    engine = w; resolve();
  };
  frame.addEventListener('load', start);
  if (frame.contentDocument?.readyState === 'complete') start();
});

// look: the post plus id, series name, theme and handle. Returns { html, problems }.
export function drawSlide(look, i) {
  try {
    engine.renderSlide(look, i);
    const el = engine.document.getElementById('slide');
    el.classList.add('slide');
    const problems = engine.checkSlide(), copy = el.cloneNode(true);
    copy.removeAttribute('id');
    return { html: copy.outerHTML, problems };
  } catch { return { html: '', problems: ['This slide is missing something. Fill in every box.'] }; }
}

// One drawing from the slides on its own, for choosing between them
const inks = new Map();
export function ink(name, theme = 'blue') {
  const el = h('span', { class: 'ink-icon', 'aria-hidden': 'true' });
  ready.then(() => {
    const key = `${name}|${theme}`;
    if (!inks.has(key)) {
      engine.renderSlide({ id: name, theme, series: '', slides: [S => engine.drawIcon(S, name, 540, 700, 400)] }, 0);
      const svg = engine.document.querySelector('#slide svg'), copy = svg.cloneNode(false);
      copy.append(svg.lastChild.cloneNode(true)); copy.setAttribute('viewBox', '290 450 500 500'); copy.removeAttribute('width'); copy.removeAttribute('height');
      inks.set(key, copy.outerHTML);
    }
    el.innerHTML = inks.get(key);
  });
  return el;
}

const fit = new ResizeObserver(all => { for (const e of all) e.target.style.setProperty('--fit', e.contentRect.width / 1080); });
const seen = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { seen.unobserve(e.target); e.target.draw(); } }, { rootMargin: '300px' });
const cache = new Map();

// A slide that scales to its box and is only drawn when it is about to be seen.
export function slide(look, i, label) {
  const el = h('div', { class: 'sheet', role: 'img', 'aria-label': label ?? `Slide ${i + 1}: ${String(look.slides[i]?.title ?? '').replace(/==|\*\*/g, '')}` });
  el.draw = async () => {
    if (look.pictures) return el.replaceChildren(h('img', { src: look.pictures[i], alt: '', loading: 'lazy', style: 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover' }));
    await ready;
    const key = `${look.id}|${look.theme}|${i}/${look.slides.length}|${JSON.stringify(look.slides[i])}`;
    if (!cache.has(key)) { if (cache.size > 300) cache.clear(); cache.set(key, drawSlide(look, i).html); }
    el.innerHTML = cache.get(key);
  };
  fit.observe(el); seen.observe(el);
  return el;
}
export function showHtml(el, html) { el.innerHTML = html; fit.observe(el); }
