// Browser-side: turns a slide described as data into a drawing, using the helpers in sketch.js.
// Text is placed first and measured, then drawings get whatever space is left.
(() => {
  const BOTTOM = 1235, GREY = '#555b6c';

  // Each icon is drawn around its centre at natural size; w and h are its real extents.
  const ICONS = {
    phone: [160, 290, S => S.D.phone(0, 0)],
    server: [190, 208, S => S.D.server(0, 0)],
    lock: [92, 140, S => S.D.lock(0, 9)],
    key: [130, 70, S => S.D.key(0, -4)],
    envelope: [140, 92, S => S.D.envelope(0, 0)],
    person: [92, 204, S => S.D.person(0, -23)],
    laptop: [312, 196, S => S.D.laptop(0, 0)],
    page: [180, 210, S => { S.D.page(0, 0, 180, 210); S.D.scribble(-66, -22, 130, 4, 34); }],
    robot: [192, 264, S => S.D.robot(0, 8)],
    ghost: [260, 326, S => S.D.ghost(0, 33)],
    eye: [124, 66, S => S.D.eye(0, 0)],
    house: [222, 200, S => S.D.house(0, 24, 170, 150)],
    wifi: [172, 120, S => S.D.wifi(0, 18)],
    tower: [104, 190, S => S.D.tower(0, 3)],
    database: [160, 190, ({ path, ellipse, C, white }) => {
      path('M-75 -65 V65 Q0 110 75 65 V-65', { fill: white }); ellipse(0, -65, 150, 50, { fill: C.hl });
      path('M-75 -20 Q0 25 75 -20'); path('M-75 24 Q0 69 75 24');
    }],
    cloud: [200, 130, ({ path, C }) => path('M-60 55 C-115 55 -110 -10 -62 -10 C-60 -70 25 -80 38 -28 C100 -38 110 55 55 55 Z', { fill: C.tint })],
    clock: [150, 150, ({ circle, line, C }) => { circle(0, 0, 145, { fill: C.tint }); line(0, 0, 0, -48, { strokeWidth: 6 }); line(0, 0, 34, 18, { strokeWidth: 6 }); }],
    coin: [140, 140, ({ circle, path, line, C }) => { circle(0, 0, 135, { fill: C.hl }); circle(0, 0, 104, { strokeWidth: 3 }); path('M18 -24 Q-22 -38 -20 -12 Q-16 4 4 2 Q26 6 20 22 Q8 38 -22 26', { strokeWidth: 6 }); line(0, -42, 0, 42, { strokeWidth: 5 }); }],
    pin: [110, 160, ({ path, circle, C, white }) => { path('M0 78 C-70 -5 -55 -78 0 -78 C55 -78 70 -5 0 78 Z', { fill: C.hl }); circle(0, -26, 40, { fill: white }); }],
    gear: [160, 160, ({ line, circle, C, white }) => {
      for (let a = 0; a < 8; a++) { const r = a * Math.PI / 4; line(Math.cos(r) * 52, Math.sin(r) * 52, Math.cos(r) * 74, Math.sin(r) * 74, { strokeWidth: 22, roughness: 0.6 }); }
      circle(0, 0, 112, { fill: C.hl }); circle(0, 0, 42, { fill: white });
    }],
    bulb: [130, 180, ({ path, line, C }) => { path('M-26 40 C-28 14 -62 2 -60 -34 C-56 -98 56 -98 60 -34 C62 2 28 14 26 40 Z', { fill: C.hl }); line(-22, 56, 22, 56); line(-18, 72, 18, 72); path('M-16 34 L-10 -18 L0 -4 L10 -18 L16 34', { strokeWidth: 3 }); }],
    search: [160, 160, ({ circle, line, C }) => { circle(-18, -18, 108, { fill: C.tint, strokeWidth: 6 }); line(24, 24, 72, 72, { strokeWidth: 14 }); }],
    chip: [170, 170, ({ box, line, C, white }) => {
      for (const k of [-34, 0, 34]) { line(k, -82, k, 82, { strokeWidth: 5 }); line(-82, k, 82, k, { strokeWidth: 5 }); }
      box(-58, -58, 116, 116, { r: 10, fill: white }); box(-30, -30, 60, 60, { r: 6, fill: C.hl });
    }],
    folder: [180, 140, ({ path, C }) => { path('M-86 62 V-58 H-26 L-6 -36 H86 V62 Z', { fill: C.hl }); path('M-86 62 L-62 -10 H104 L86 62 Z', { fill: C.tint }); }],
    warning: [170, 150, ({ path, line, circle }) => { path('M0 -72 L82 68 H-82 Z', { fill: '#ffe08a', strokeWidth: 6 }); line(0, -26, 0, 22, { strokeWidth: 9 }); circle(0, 44, 10, { fill: '#23283a' }); }],
    battery: [200, 100, ({ box, line, C, white }) => { box(-96, -46, 176, 92, { r: 14, fill: white, strokeWidth: 6 }); box(82, -18, 14, 36, { r: 4, fill: '#23283a' }); for (const x of [-82, -30, 22]) box(x, -32, 44, 64, { r: 6, fill: C.hl }); }],
    'battery-low': [200, 100, ({ box, line, C, white }) => { box(-96, -46, 176, 92, { r: 14, fill: white, strokeWidth: 6 }); box(82, -18, 14, 36, { r: 4, fill: '#23283a' }); box(-82, -32, 36, 64, { r: 6, fill: C.hl }); }],
    headphones: [170, 170, ({ path, box, C }) => { path('M-66 20 C-72 -104 72 -104 66 20', { strokeWidth: 8 }); box(-82, 6, 40, 74, { r: 14, fill: C.hl }); box(42, 6, 40, 74, { r: 14, fill: C.hl }); }],
    satellite: [230, 150, ({ box, line, path, C, white }) => { for (const k of [-1, 1]) { box(k * 75 - 38, -34, 76, 52, { r: 4, fill: C.hl }); line(k * 75, -34, k * 75, 18, { strokeWidth: 3 }); } box(-28, -44, 56, 72, { r: 8, fill: white }); path('M-24 46 Q0 66 24 46'); path('M-38 58 Q0 92 38 58'); }],
    card: [200, 130, ({ box, line, C, white }) => { box(-98, -62, 196, 124, { r: 14, fill: white }); box(-98, -36, 196, 24, { r: 2, fill: '#23283a' }); box(-80, 8, 42, 30, { r: 6, fill: C.hl }); line(0, 26, 72, 26, { strokeWidth: 3 }); }],
    chat: [200, 150, S => { S.D.bubble(0, -14, 190, 112); for (const k of [-42, 0, 42]) S.circle(k, -14, 14, { fill: S.INK }); }],
    // System design drawings
    users: [214, 150, ({ circle, path, C, white }) => {
      for (const [x, y, f] of [[-58, -6, C.tint], [58, -6, C.tint], [0, 8, C.hl]]) { path(`M${x - 40} ${y + 66} Q${x - 42} ${y - 4} ${x} ${y - 6} Q${x + 42} ${y - 4} ${x + 40} ${y + 66} Z`, { fill: f }); circle(x, y - 36, 48, { fill: white }); }
    }],
    globe: [160, 160, ({ circle, ellipse, line, path, C }) => { circle(0, 0, 150, { fill: C.tint }); ellipse(0, 0, 66, 150); line(-75, 0, 75, 0); path('M-64 -38 Q0 -26 64 -38'); path('M-64 38 Q0 50 64 38'); }],
    browser: [200, 160, ({ box, circle, line, white }) => {
      box(-98, -76, 196, 152, { r: 10, fill: white }); line(-98, -42, 98, -42);
      ['#ff8f8f', '#ffd445', '#76dba4'].forEach((c, i) => circle(-76 + i * 20, -59, 12, { fill: c, strokeWidth: 2 }));
      for (const [y, w] of [[-12, 140], [16, 140], [44, 84]]) line(-70, y, -70 + w, y, { strokeWidth: 5, stroke: '#8b90a0' });
    }],
    balancer: [220, 186, ({ box, line, path, C, white }) => {
      box(-52, -92, 104, 50, { r: 10, fill: C.hl }); path('M-22 -67 H22 M12 -76 L22 -67 L12 -58', { strokeWidth: 4 });
      for (const x of [-80, 0, 80]) { line(0, -42, x, 34, { strokeWidth: 5 }); box(x - 30, 42, 60, 50, { r: 8, fill: white }); line(x - 16, 60, x + 16, 60, { strokeWidth: 4 }); }
    }],
    bolt: [130, 180, ({ path }) => path('M20 -88 L-54 14 H-4 L-24 88 L54 -18 H4 Z', { fill: '#ffe08a', strokeWidth: 5 })],
    queue: [236, 100, ({ box, line, path, C, white }) => {
      [-112, -60, -8].forEach((x, i) => box(x, -30, 44, 60, { r: 8, fill: i === 2 ? C.hl : white }));
      line(52, 0, 112, 0, { strokeWidth: 6 }); path('M96 -15 L114 0 L96 15', { strokeWidth: 6 });
    }],
    shield: [140, 170, ({ path, C }) => { path('M0 -82 L66 -58 Q68 30 0 82 Q-68 30 -66 -58 Z', { fill: C.hl }); path('M-28 0 L-6 24 L32 -22', { strokeWidth: 9 }); }],
    swap: [210, 120, ({ line, path, C }) => {
      line(-92, -28, 88, -28, { strokeWidth: 6, stroke: C.accent }); path('M70 -46 L92 -28 L70 -10', { strokeWidth: 6, stroke: C.accent });
      line(92, 28, -88, 28, { strokeWidth: 6 }); path('M-70 10 L-92 28 L-70 46', { strokeWidth: 6 });
    }],
    chart: [180, 150, ({ line, box, path, C }) => {
      line(-82, -68, -82, 66, { strokeWidth: 5 }); line(-82, 66, 88, 66, { strokeWidth: 5 });
      for (const [x, h] of [[-62, 40], [-18, 72], [26, 108]]) box(x, 66 - h, 32, h, { r: 4, fill: C.hl });
      path('M-64 4 Q0 -18 70 -64 M52 -64 H72 V-44', { strokeWidth: 5 });
    }],
  };

  const icon = (S, name, cx, cy, size) => {
    const [w, h, draw] = ICONS[name], s = Math.min(size / h, size * 1.2 / w);
    S.g(cx, cy, s, () => draw(S));
    return { w: w * s, h: h * s };
  };
  const height = d => d.offsetHeight;
  const heading = (S, s, o) => 150 + height(S.title(s.title, o));
  const para = (S, y, text, o = {}) => (text ? y + height(S.t(84, y, 900, text, { size: 46, ...o })) : y);
  const bottomNote = (S, y, text) => { // text pinned under the drawing; returns where the drawing must end
    if (!text) return BOTTOM;
    const d = S.t(84, 0, 900, text, { size: 46 }), top = Math.min(BOTTOM - height(d), y + 620);
    d.style.top = top + 'px';
    return top - 20;
  };

  const LAYOUTS = {
    hook(S, s) {
      if (s.scene && Object.hasOwn(window.SCENES, s.scene)) return void window.SCENES[s.scene](S, s);
      const n = s.title.replace(/==|\*\*/g, '').length;
      let y = heading(S, s, { size: n <= 18 ? 136 : n <= 30 ? 112 : 96, lh: 1.1 });
      y = para(S, y + 24, s.text, { size: 52 }) + 30;
      const room = BOTTOM - y, two = s.icons.length === 2, size = Math.min(two ? 330 : 470, room - (two ? 70 : 10));
      if (size < 200) return S.issue('too much text above the drawing');
      const cy = y + room / 2 - (two ? 30 : 0);
      let edges;
      if (!two) return void icon(S, s.icons[0].icon, 540, cy, size);
      edges = s.icons.map((k, i) => {
        const x = i ? 820 : 260, d = icon(S, k.icon, x, cy, size);
        if (k.label) S.label(x, cy + size / 2 + 12, k.label, { w: 420, size: 42, bold: true });
        return x + (i ? -1 : 1) * (d.w / 2 + 30);
      });
      if (S.vs) S.label(540, cy - 50, 'vs', { w: 120, size: 76, bold: true, color: S.C.accent });
      else S.arrow(Math.max(edges[0], 440), cy, Math.min(edges[1], 640), cy, { ...S.dash, bend: 50, stroke: S.C.accent, strokeWidth: 5 });
    },

    idea(S, s) {
      const y = para(S, heading(S, s) + 16, s.text) + 30, end = bottomNote(S, y, s.note), n = s.icons.length;
      const labels = s.icons.map(k => (k.label ? height(S.label(0, -900, k.label, { w: 860 / n, size: 38, bold: true, lh: 1.2 })) : 0));
      S.dropLast(labels.filter(Boolean).length);
      const labelH = Math.max(0, ...labels), size = Math.min([0, 380, 290, 210][n], end - y - labelH - 40);
      if (size < 130) return S.issue('too much text, no room left for the drawing');
      const cy = y + (end - y - labelH - 20) / 2, xs = [[540], [280, 800], [210, 540, 870]][n - 1];
      const drawn = s.icons.map((k, i) => {
        const d = icon(S, k.icon, xs[i], cy, size);
        if (k.label) S.label(xs[i], cy + size / 2 + 20, k.label, { w: 860 / n, size: 38, bold: true, lh: 1.2 });
        return d;
      });
      if (s.connected) for (let i = 0; i < n - 1; i++) S.arrow(xs[i] + drawn[i].w / 2 + 22, cy, xs[i + 1] - drawn[i + 1].w / 2 - 22, cy, { stroke: S.C.accent });
    },

    flow(S, s) {
      const top = heading(S, s) + 40, pitch = Math.min(235, (BOTTOM - top) / s.steps.length);
      s.steps.forEach((k, i) => {
        const y = top + i * pitch;
        S.D.num(130, y + 34, i + 1);
        if (i < s.steps.length - 1) S.arrow(130, y + 74, 130, y + pitch - 6, { stroke: S.C.accent, head: 18 });
        const h = height(S.t(210, y - 6, 570, k.title, { size: 48, bold: true, lh: 1.2 }));
        const h2 = height(S.t(210, y - 6 + h, 570, k.text, { size: 40, color: GREY, lh: 1.2 }));
        if (h + h2 > pitch - 4) S.issue(`step ${i + 1} has too much text`);
        icon(S, k.icon, 895, y + 44, Math.min(130, pitch * 0.72));
      });
    },

    compare(S, s) {
      const top = heading(S, s) + 30, rowTop = top + 110, rh = Math.min(200, (BOTTOM - rowTop) / s.rows.length), bottom = rowTop + rh * s.rows.length;
      S.box(80, top, 920, bottom - top, { fill: S.white });
      S.marker(356, top + 56, 976, 76);
      S.t(364, top + 24, 290, s.a, { size: 46, bold: true });
      S.t(684, top + 24, 300, s.b, { size: 46, bold: true });
      s.rows.forEach((r, i) => {
        const y = rowTop + i * rh;
        S.line(96, y, 984, y, { strokeWidth: 2.5, stroke: '#9a9fae' });
        [[106, 230, r.name, { size: 37, bold: true, color: S.C.accent }], [364, 285, r.a, { size: 40 }], [684, 300, r.b, { size: 40 }]].forEach(([x, w, text, o]) => {
          const d = S.t(x, y, w, text, { lh: 1.2, ...o }), h = height(d);
          d.style.top = y + (rh - h) / 2 + 4 + 'px';
          if (h > rh - 8) S.issue(`table row ${i + 1} has too much text`);
        });
      });
      S.line(662, top + 8, 662, bottom - 8, { strokeWidth: 3 });
      S.line(344, top + 8, 344, bottom - 8, { strokeWidth: 3 });
    },

    cards(S, s) {
      const top = heading(S, s) + 36, end = s.note ? bottomNote(S, top + 300, s.note) : BOTTOM;
      const n = s.items.length, gap = 30, h = Math.min(330, (end - top - gap * (n - 1)) / n);
      s.items.forEach((k, i) => {
        const y = top + i * (h + gap);
        S.box(80, y, 920, h, { fill: i % 2 ? S.C.tint : S.white });
        S.D.num(150, y + h / 2, i + 1);
        const a = S.t(220, y, 750, k.title, { size: 48, bold: true, lh: 1.2 }), b = S.t(220, y, 750, k.text, { size: 42, lh: 1.25 });
        const total = height(a) + height(b) + 8, start = y + (h - total) / 2 + 4;
        if (total > h - 20) S.issue(`card ${i + 1} has too much text`);
        a.style.top = start + 'px'; b.style.top = start + height(a) + 8 + 'px';
      });
    },

    dos(S, s) {
      const top = heading(S, s) + 36, h = (BOTTOM - top - 50) / 2;
      [[s.good_title, s.good, S.D.check, S.C.tint], [s.bad_title, s.bad, S.D.cross, S.white]].forEach(([name, list, mark, fill], k) => {
        const y = top + k * (h + 50), pitch = Math.min(92, (h - 120) / list.length);
        S.box(80, y, 920, h, { fill });
        S.t(120, y + 22, 840, name, { size: 50, bold: true });
        list.forEach((x, i) => {
          const ly = y + 118 + i * pitch;
          mark(146, ly + 32);
          if (height(S.t(200, ly, 780, x, { size: 44 })) > pitch + 6) S.issue(`"${x}" is too long for one line`);
        });
      });
    },

    code(S, s) {
      const top = heading(S, s) + 30, d = S.t(84, 0, 900, s.text, { size: 46 });
      const lines = `${s.code.trimEnd()}\n${s.output.trimEnd()}`.split('\n').length;
      const size = Math.min(46, Math.floor((BOTTOM - top - height(d) - 140 - 120) / (lines * 1.45))); // both boxes share one size
      let y = codeBox(S, top, s.code, size) + 28;
      d.style.top = y + 'px';
      y += height(d);
      S.t(84, y + 18, 400, 'It prints:', { size: 40, color: GREY });
      y = codeBox(S, y + 84, s.output, size);
      if (y > BOTTOM + 10) S.issue('the code and text are too tall together');
    },

    quiz(S, s) {
      const y = codeBox(S, heading(S, s, { size: 84 }) + 30, s.code, 46) + 44;
      s.options.forEach((o, i) => {
        const oy = y + i * 116;
        S.box(80, oy, 920, 96, { fill: S.white, strokeWidth: 3 });
        S.t(115, oy + 16, 60, 'ABC'[i], { size: 50, bold: true, color: S.C.accent });
        S.t(195, oy + 24, 780, o, { size: 36, mono: /['"[\]{}()\d]/.test(o) });
      });
      if (y + 2 * 116 + 96 > BOTTOM + 10) S.issue('the code is too tall to fit the options');
    },

    say(S, s) {
      const top = heading(S, s, { size: 72 }) + 60;
      const size = s.quote.length < 110 ? 66 : s.quote.length < 190 ? 54 : 48, q = S.t(130, top + 46, 820, s.quote, { size, lh: 1.4 }), h = height(q) + 92;
      S.paper(90, top, 900, h);
      const y = top + h + 50, w = 620, d = S.t(84, y, w, s.question, { size: 52 });
      if (y + height(d) > BOTTOM) S.issue('too much text on the last slide');
      const k = Math.min(1.9, (BOTTOM + 40 - y) / 215);
      S.D.person(870, y + 82 * k, k, { up: 1 });
    },
  };

  function codeBox(S, y, source, max) {
    const lines = source.replace(/\n+$/, '').split('\n'), longest = Math.max(...lines.map(l => l.length));
    return S.code(80, y, 920, lines, { size: Math.max(34, Math.min(max, Math.floor(850 / (longest * 0.602)))), lh: 1.45 });
  }

  window.drawLayout = (S, slide) => LAYOUTS[slide.layout](S, slide);
  window.ICON_NAMES = Object.keys(ICONS);
  window.drawIcon = icon; // the Studio's picture picker
})();
