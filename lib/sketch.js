// Browser-side sketch engine: handwriting text + rough pen strokes on squared or dotted paper.
(() => {
  const W = 1080, H = 1350, INK = '#23283a';
  const THEMES = {
    blue:   { accent: '#2f6fde', hl: '#b9dcff', tint: '#e8f2ff' },
    green:  { accent: '#178a55', hl: '#b6efc9', tint: '#e5f8ec' },
    purple: { accent: '#7448cf', hl: '#dccbff', tint: '#f1ebff' },
    orange: { accent: '#d4620f', hl: '#ffd6a0', tint: '#fff1dd' },
    yellow: { accent: '#e4572e', hl: '#ffd84d', tint: '#e2f3fb' },
    red:    { accent: '#d22f4d', hl: '#ffc4cf', tint: '#ffebef' },
    teal:   { accent: '#0f7f86', hl: '#a8eef0', tint: '#e3f7f7' },
  };
  let seed, svg, rc, root, parent, C, boxes, issues, zoom = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const jit = a => (rnd() * 2 - 1) * a;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const white = '#fffefa';

  const add = node => { parent.appendChild(node); return node; };
  const opt = (o = {}) => ({
    stroke: INK, roughness: 1.3, bowing: 1.2, fillStyle: 'solid',
    seed: Math.floor(rnd() * 1e6) + 1, ...o, strokeWidth: (o.strokeWidth ?? 4) * zoom ** -0.6,
  });
  const box = (x, y, w, h, o = {}) => {
    const r = o.r ?? 18;
    return add(rc.path(`M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`, opt(o)));
  };
  const circle = (x, y, d, o) => add(rc.circle(x, y, d, opt(o)));
  const ellipse = (x, y, w, h, o) => add(rc.ellipse(x, y, w, h, opt(o)));
  const line = (x1, y1, x2, y2, o) => add(rc.line(x1, y1, x2, y2, opt(o)));
  const path = (d, o) => add(rc.path(d, opt(o)));
  const dash = { strokeLineDash: [16, 14], disableMultiStroke: true };
  const marker = (x1, y, x2, width) => {
    const h = width / 2, m = (x1 + x2) / 2, j = () => jit(5);
    path(`M${x1 + 4} ${y - h + j()} Q${m} ${y - h + j()} ${x2 + 6} ${y - h + 3 + j()} Q${x2 + 12} ${y} ${x2 - 4} ${y + h + j()} Q${m} ${y + h + j()} ${x1 - 2} ${y + h - 2 + j()} Q${x1 - 10} ${y} ${x1 + 4} ${y - h} Z`, { fill: C.hl, stroke: 'none', roughness: 0.5 });
  };

  // bend > 0 curves to the left of travel
  function arrow(x1, y1, x2, y2, o = {}) {
    const { bend = 0, head = 24, ...rest } = o;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const cx = (x1 + x2) / 2 + (dy / L) * bend, cy = (y1 + y2) / 2 - (dx / L) * bend;
    path(`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`, { roughness: 0.9, ...rest });
    const a = Math.atan2(y2 - cy, x2 - cx);
    const { strokeLineDash, ...solid } = rest;
    for (const s of [-1, 1]) line(x2, y2, x2 - head * Math.cos(a + s * 0.5), y2 - head * Math.sin(a + s * 0.5), { roughness: 0.6, ...solid });
  }

  const stroke = () => {
    const a = () => (3 + rnd() * 7).toFixed(1), b = () => (90 + rnd() * 7).toFixed(1);
    const d = `M1 ${a()} Q30 ${a()} 60 ${a()} T99 ${a()} Q100 50 98.6 ${b()} Q60 ${b()} 35 ${b()} T.6 ${b()} Q0 50 1 10 Z`;
    return `url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${d}' fill='${C.hl}'/></svg>`).replace(/'/g, '%27')}&quot;)`;
  };

  // Text markup: ==highlight==, **accent bold**. Every word gets a slight hand wobble.
  function t(x, y, w, text, o = {}) {
    const d = document.createElement('div');
    const size = o.size ?? 42;
    d.className = 't ' + (o.mono ? 'code' : 'hand');
    Object.assign(d.style, {
      left: x + 'px', top: y + 'px', width: w + 'px', fontSize: size + 'px',
      fontWeight: o.bold ? 700 : 400, color: o.color ?? INK, textAlign: o.align ?? 'left',
      lineHeight: o.lh ?? 1.32, transform: `rotate(${o.rot ?? 0}deg)`,
    });
    const word = s => s.split(/(\s+)/).map(p => !p ? '' : /^\s+$/.test(p) ? (p.includes('\n') ? '<br>' : ' ')
      : `<span class="w" style="transform:translateY(${jit(size * 0.025).toFixed(2)}px) rotate(${jit(0.9).toFixed(2)}deg)">${esc(p)}</span>`).join('');
    d.innerHTML = text.split(/(==(?=\S).+?(?<=\S)==|\*\*(?=\S).+?(?<=\S)\*\*)/s).map(p =>
      /^==\S/.test(p) ? `<mark style="background-image:${stroke()}">${word(p.slice(2, -2))}</mark>`
      : /^\*\*\S/.test(p) ? `<b style="color:${C.accent}">${word(p.slice(2, -2))}</b>` : word(p)).join('');
    root.appendChild(d);
    boxes.push({ d, text, h: o.h, size });
    return d;
  }
  const title = (s, o = {}) => t(80, 150, 920, s, { size: 76, bold: true, lh: 1.14, ...o });
  const label = (cx, y, s, o = {}) => t(cx - (o.w ?? 300) / 2, y, o.w ?? 300, s, { size: 36, align: 'center', ...o });

  function g(x, y, s, fn, rot = 0) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('transform', `translate(${x} ${y}) rotate(${rot}) scale(${s})`);
    const prev = parent, z = zoom; prev.appendChild(el); parent = el; zoom *= s; fn(); parent = prev; zoom = z;
  }

  // ---- doodles: origin is the centre ----
  const D = {
    phone(x, y, s = 1, rot = 0) {
      g(x, y, s, () => {
        box(-80, -145, 160, 290, { r: 26, fill: white });
        line(-22, -122, 22, -122);
        box(-64, -104, 128, 214, { r: 8, strokeWidth: 2.5, fill: C.tint });
      }, rot);
    },
    bubble(x, y, w, h, o = {}) {
      const k = o.left ? -1 : 1, bx = x + k * (w / 2 - 34);
      box(x - w / 2, y - h / 2, w, h, { r: 24, fill: C.hl });
      path(`M${bx - 12 * k} ${y + h / 2} L${bx + 22 * k} ${y + h / 2 + 30} L${bx + 14 * k} ${y + h / 2 - 2}`, { fill: C.hl });
    },
    server(x, y, s = 1) {
      g(x, y, s, () => {
        for (const i of [-1, 0, 1]) {
          box(-95, i * 72 - 32, 190, 64, { r: 10, fill: i ? white : C.tint });
          circle(-62, i * 72, 16, { fill: C.accent, strokeWidth: 2 });
          line(-20, i * 72, 62, i * 72, { strokeWidth: 3 });
        }
      });
    },
    lock(x, y, s = 1) {
      g(x, y, s, () => {
        path('M-30 -10 V-42 C-30 -86 30 -86 30 -42 V-10', { strokeWidth: 7, roughness: 0.7 });
        box(-46, -14, 92, 74, { r: 12, fill: C.hl });
        circle(0, 16, 16, { fill: INK, strokeWidth: 2 });
        line(0, 20, 0, 40, { strokeWidth: 6 });
      });
    },
    key(x, y, s = 1, rot = 0) {
      g(x, y, s, () => {
        circle(-42, 0, 48, { fill: C.hl, strokeWidth: 5 });
        circle(-42, 0, 14, { fill: white });
        line(-18, 0, 60, 0, { strokeWidth: 6 });
        line(58, 0, 58, 22, { strokeWidth: 6 });
        line(38, 0, 38, 18, { strokeWidth: 6 });
      }, rot);
    },
    envelope(x, y, s = 1, rot = 0) {
      g(x, y, s, () => {
        box(-70, -46, 140, 92, { r: 8, fill: white });
        path('M-68 -42 L0 14 L68 -42');
        circle(0, 14, 24, { fill: C.accent, strokeWidth: 2 });
      }, rot);
    },
    person(x, y, s = 1, o = {}) {
      g(x, y, s, () => {
        path(o.up ? 'M-46 -10 L-30 8 L0 4 L32 -14 L46 -42' : 'M-40 48 L-26 14 L0 4 L26 14 L40 48', { strokeWidth: 5 });
        line(0, -8, 0, 70, { strokeWidth: 5 });
        path('M-28 124 L0 70 L28 124', { strokeWidth: 5 });
        circle(0, -44, 68, { fill: white, strokeWidth: 5 });
        for (const k of [-11, 11]) circle(k, -48, 5, { fill: INK, strokeWidth: 3 });
        path('M-13 -34 Q0 -22 13 -34', { strokeWidth: 3 });
      });
    },
    laptop(x, y, s = 1) {
      g(x, y, s, () => {
        box(-120, -95, 240, 160, { r: 12, fill: white });
        box(-104, -80, 208, 130, { r: 4, strokeWidth: 2.5, fill: C.tint });
        path('M-120 66 L-156 100 H156 L120 66 Z', { fill: white });
      });
    },
    page(x, y, w, h) {
      box(x - w / 2, y - h / 2, w, h, { r: 16, fill: white });
      line(x - w / 2, y - h / 2 + 50, x + w / 2, y - h / 2 + 50, { strokeWidth: 3 });
      ['#ff8a80', '#ffd166', '#8fd694'].forEach((f, i) => circle(x - w / 2 + 30 + i * 32, y - h / 2 + 26, 18, { fill: f, strokeWidth: 2 }));
    },
    scribble(x, y, w, n = 3, gap = 34) {
      for (let i = 0; i < n; i++) line(x, y + i * gap, x + w * (i === n - 1 ? 0.6 : 0.9 + rnd() * 0.1), y + i * gap, { strokeWidth: 3, stroke: '#9a9fae' });
    },
    robot(x, y, s = 1, o = {}) {
      const dx = o.look ?? 0;
      g(x, y, s, () => {
        line(0, -92, 0, -122);
        circle(0, -130, 20, { fill: C.accent });
        box(-82, -92, 164, 120, { r: 28, fill: C.tint });
        for (const k of [-34, 34]) { circle(k, -38, 34, { fill: white }); circle(k + dx, -38, 10, { fill: INK }); }
        path(o.oops ? 'M-24 4 Q-12 -10 0 4 T24 4' : 'M-24 -4 Q0 16 24 -4');
        line(-58, 64, -96, 96, { strokeWidth: 5 });
        line(58, 64, 96, 96, { strokeWidth: 5 });
        box(-58, 40, 116, 84, { r: 14, fill: white });
        circle(0, 80, 22, { fill: C.hl });
      });
    },
    ghost(x, y, s = 1) {
      g(x, y, s, () => {
        path('M-110 130 V-30 C-110 -170 110 -170 110 -30 V130 L73 98 L37 130 L0 98 L-37 130 L-73 98 Z', { fill: white, strokeWidth: 5 });
        for (const k of [-1, 1]) { circle(k * 42, -22, 62, { strokeWidth: 5, fill: INK }); line(k * 48 - 8, -38, k * 48 + 4, -28, { stroke: white }); }
        line(-12, -22, 12, -22, { strokeWidth: 5 });
        ellipse(0, -112, 260, 40, { fill: INK });
        path('M-76 -116 L-62 -196 Q0 -172 62 -196 L76 -116 Z', { fill: INK });
        path('M-72 -134 L72 -134', { stroke: C.hl, strokeWidth: 14, roughness: 0.5 });
        path('M-20 40 Q0 54 20 40');
      });
    },
    eye(x, y, s = 1) {
      g(x, y, s, () => {
        path('M-62 0 Q0 -62 62 0 Q0 62 -62 0 Z', { fill: white });
        circle(0, 0, 46, { fill: C.hl });
        circle(0, 0, 18, { fill: INK });
      });
    },
    house(x, y, w, h) {
      box(x - w / 2, y - h / 2, w, h, { r: 4, fill: white });
      path(`M${x - w / 2 - 26} ${y - h / 2} L${x} ${y - h / 2 - Math.min(w * 0.28, 115)} L${x + w / 2 + 26} ${y - h / 2} Z`, { fill: C.hl });
    },
    wifi(x, y, s = 1) {
      g(x, y, s, () => {
        for (const r of [30, 58, 86]) path(`M${-r} ${-r * 0.55 + 20} Q0 ${-r * 1.35 + 20} ${r} ${-r * 0.55 + 20}`, { strokeWidth: 7 });
        circle(0, 26, 18, { fill: INK });
      });
    },
    tower(x, y, s = 1) {
      g(x, y, s, () => {
        path('M-50 90 L0 -60 L50 90');
        line(-34, 42, 34, 42); line(-18, -8, 18, -8); line(-34, 42, 18, -8);
        circle(0, -68, 20, { fill: C.accent });
        path('M-32 -96 Q-52 -68 -32 -40'); path('M32 -96 Q52 -68 32 -40');
      });
    },
    ticks(x, y, n, color, s = 1) {
      for (let i = 0; i < n; i++) path(`M${x + i * 24 * s} ${y} L${x + (14 + i * 24) * s} ${y + 16 * s} L${x + (42 + i * 24) * s} ${y - 20 * s}`, { stroke: color, strokeWidth: 7 * s, roughness: 0.7 });
    },
    check(x, y) { path(`M${x - 18} ${y} L${x - 4} ${y + 16} L${x + 24} ${y - 20}`, { stroke: '#178a55', strokeWidth: 8 }); },
    cross(x, y, s = 1) {
      const r = 17 * s, o = { stroke: '#d22f4d', strokeWidth: 8 * s };
      line(x - r, y - r, x + r, y + r, o); line(x + r, y - r, x - r, y + r, o);
    },
    num(x, y, n) { circle(x, y, 62, { fill: C.hl }); label(x, y - 25, String(n), { w: 60, size: 40, bold: true }); },
  };

  // ---- shared layouts ----
  function code(x, y, w, lines, o = {}) {
    const size = o.size ?? 38, lh = size * (o.lh ?? 1.62), h = lines.length * lh + 60;
    box(x, y, w, h, { fill: white });
    for (const i of o.mark ?? []) marker(x + 24, y + 30 + i * lh + lh / 2, x + w - 24, lh * 0.8);
    lines.forEach((l, i) => {
      const d = document.createElement('div');
      d.className = 't code';
      Object.assign(d.style, { left: x + 34 + 'px', top: y + 30 + i * lh + 'px', width: w - 60 + 'px', fontSize: size + 'px', lineHeight: lh + 'px' });
      d.textContent = l; root.appendChild(d); boxes.push({ d, text: l, size, w: w - 60 });
    });
    return y + h;
  }
  function paper(x, y, w, h, rot = -0.6) { // taped paper note
    g(x + w / 2, y + h / 2, 1, () => {
      add(rc.rectangle(-w / 2, -h / 2, w, h, opt({ fill: C.tint, strokeWidth: 3 })));
      path(`M-60 ${-h / 2 - 2} L60 ${-h / 2 - 6}`, { stroke: C.hl, strokeWidth: 34, roughness: 0.4, disableMultiStroke: true });
    }, rot);
  }
  function note(x, y, w, h, text, o = {}) {
    const rot = -0.6;
    paper(x, y, w, h, rot);
    t(x + 40, y + 46, w - 80, text, { size: 42, h: h - 60, rot, ...o });
  }

  // Two papers for variety: a post keeps the same one on every slide, picked from its name unless the post says paper: 'dots' or 'squares'.
  const paperOf = id => ([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) % 2 ? 'dots' : 'squares');

  window.renderSlide = (post, i) => {
    C = THEMES[post.theme];
    seed = [...post.id + i].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
    boxes = []; issues = []; zoom = 1;
    document.body.innerHTML = `<div id="slide"><svg width="${W}" height="${H}"></svg></div>`;
    root = document.getElementById('slide'); root.className = post.paper === 'dots' || post.paper === 'squares' ? post.paper : paperOf(post.id); svg = root.firstChild; parent = svg; rc = rough.svg(svg);
    const n = post.slides.length;
    marker(84, 92, 100 + post.series.length * 16.5, 42);
    t(88, 66, 620, post.series, { size: 36, bold: true });
    t(880, 66, 120, `${i + 1}/${n}`, { size: 36, align: 'right', color: '#6b7080' });
    const S = { INK, C, white, dash, t, title, label, box, circle, ellipse, line, path, marker, arrow, code, note, paper, g, D,
      vs: post.series === 'This vs That', issue: m => { issues.push(m); },
      dropLast: n => { for (; n > 0; n--) boxes.pop().d.remove(); } };
    const slide = post.slides[i];
    typeof slide === 'function' ? slide(S) : drawLayout(S, slide);
    if (post.website && i === n - 1) {
      marker(84, 1290, 670, 50);
      t(88, 1264, 660, `More, free: ${post.website}`, { size: 37, bold: true });
    } else if (post.handle) t(80, 1262, 520, `© @${post.handle}`, { size: 34, color: '#6b7080' });
    if (i < n - 1) {
      t(760, 1262, 180, i ? 'next' : 'swipe', { size: 38, align: 'right', color: C.accent, bold: true });
      arrow(952, 1290, 1004, 1290, { stroke: C.accent, bend: 8, head: 18 });
    }
  };

  // Layout checks: text too small, outside margins, overflowing, or colliding with other text.
  window.checkSlide = () => {
    const out = [...issues], rects = [];
    if (root.querySelector('img,script,iframe,style')) out.push('text was treated as markup');
    for (const b of boxes) {
      if (!b.text) continue;
      const r = document.createRange(); r.selectNodeContents(b.d);
      const q = r.getBoundingClientRect(), name = JSON.stringify(b.text.slice(0, 32));
      if (b.size < 34) out.push(`${name} too small (${b.size}px)`);
      if (q.left < 50 || q.right > W - 50 || q.top < 40 || q.bottom > H - 25) out.push(`${name} outside margin ${[q.left, q.top, q.right, q.bottom].map(Math.round)}`);
      if (b.h && q.height > b.h + 8) out.push(`${name} overflows: ${Math.round(q.height)} > ${b.h}`);
      if (b.w && q.width > b.w) out.push(`${name} too wide: ${Math.round(q.width)} > ${b.w}`);
      const lines = [...r.getClientRects()].filter(c => c.width > 3).map(c => ({ l: c.left, r: c.right, t: c.top + c.height * 0.25, b: c.bottom - c.height * 0.25 }));
      for (const p of rects) if (p.lines.some(a => lines.some(c => a.l < c.r - 4 && c.l < a.r - 4 && a.t < c.b && c.t < a.b))) out.push(`${name} collides with ${p.name}`);
      rects.push({ name, lines });
    }
    return out;
  };
})();
