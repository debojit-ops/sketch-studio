// Browser-side: one big drawing for the opening slide, made for one post. A "hook" slide with scene: "<name>" shows it instead of its icons.
(() => {
  // A real QR code for the website (version 3, level H), one number per row of 29 squares. Capitals keep it small; the address opens the same.
  const QR = [533139327, 273164097, 391157341, 391765341, 391107933, 273506881, 534074751, 19456, 57594380, 287167984, 375911203, 279908087, 510574043, 237228906, 410356733, 168246317, 407665424, 470199754, 450314847, 520492744, 535737847, 1153310, 533727070, 272958747, 391408126, 391786922, 391111895, 273226376, 533363742];
  const GREEN = '#178a55';

  // Title and text above the drawing. The drawing starts at a fixed height, so say so when they do not fit.
  function top(S, s, size, start) {
    const y = 140 + S.t(80, 140, 940, s.title, { size, bold: true, lh: 1.08 }).offsetHeight;
    const end = s.text ? y + 14 + S.t(80, y + 14, 940, s.text, { size: 52 }).offsetHeight : y;
    if (end > start) S.issue('too much text above the drawing');
  }

  const SCENES = {
    'torn-qr'(S, s) {
      top(S, s, 134, 530);
      const n = QR.length, c = 19, q = 45, W = n * c + 2 * q, on = (x, y) => (QR[y] >> (n - 1 - x)) & 1;
      const edge = [[1, .66], [.94, .711], [.915, .686], [.864, .779], [.822, .762], [.788, .856], [.737, .847], [.72, .932], [.677, .941], [.66, 1]].map(p => p.map(v => v * W));
      const cut = [...edge, [W, W]], line = edge.map(p => p.join(' ')).join(' L');
      const torn = (x, y) => cut.reduce((r, [a, b], i) => { const [d, e] = cut.at(i - 1); return (b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a ? !r : r; }, false);
      const squares = piece => {
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const mine = x => x < n && on(x, y) && torn(q + (x + .5) * c, q + (y + .5) * c) === piece;
          if (!mine(x)) continue;
          let e = x; while (mine(e + 1)) e++;
          S.path(`M${q + x * c} ${q + y * c} H${q + (e + 1) * c} v${c} H${q + x * c} Z`, { fill: S.INK, strokeWidth: 1.5, roughness: .6, bowing: .4 });
          x = e;
        }
      };
      const paper = { strokeWidth: 5, roughness: .8, bowing: .5 };
      S.g(84, 535, 1, () => { S.path(`M0 0 H${W} L${line} L0 ${W} Z`, { ...paper, fill: S.white }); squares(false); }, -2);
      S.g(222, 548, 1, () => { S.path(`M${line} L${W} ${W} Z`, { ...paper, fill: S.C.hl }); squares(true); }, 3);
      S.circle(886, 640, 190, { fill: '#b6efc9', strokeWidth: 6 });
      S.path('M838 642 L872 682 L938 598', { stroke: GREEN, strokeWidth: 20, roughness: .7 });
    },

    crowd(S, s) { // everyone at one calm laptop
      const { C, INK, white } = S;
      top(S, s, 108, 490);
      S.g(540, 645, 1.42, () => {
        S.D.laptop(0, 0);
        for (const k of [-34, 34]) S.path(`M${k - 14} -26 Q${k} -42 ${k + 14} -26`, { strokeWidth: 6 });
        S.path('M-30 4 Q0 32 30 4', { strokeWidth: 6 });
      });
      for (const [x, y, k, r] of [[770, 560, 1.1, 0], [860, 660, .9, -10], [250, 560, 1.1, 75], [170, 665, .9, 80], [945, 560, .75, 0], [110, 545, .75, 75]])
        S.g(x, y, k, () => S.path('M0 0 L0 62 L15 48 L26 74 L38 68 L27 43 L47 42 Z', { fill: white, strokeWidth: 5, roughness: .6 }), r);
      const shirts = [C.tint, white, C.hl, white, C.tint, C.hl, white];
      const one = (x, y, k, fill, i) => S.g(x, y, k, () => {
        if (i % 3 === 1) for (const a of [-1, 1]) { S.line(a * 44, 48, a * 62, -40, { strokeWidth: 5 }); S.circle(a * 63, -48, 20, { fill: white }); }
        S.path('M-58 130 Q-60 34 0 32 Q60 34 58 130 Z', { fill });
        S.circle(0, 0, 76, { fill: white });
        for (const a of [-12, 12]) S.circle(a, -6, 6, { fill: INK, strokeWidth: 3 });
        i % 4 === 2 ? S.circle(0, 14, 13, { strokeWidth: 3 }) : S.path('M-12 9 Q0 21 12 9', { strokeWidth: 3 });
      });
      let i = 0;
      [[830, .62, 13], [890, .76, 11], [962, .92, 9], [1050, 1.12, 8]].forEach(([y, k, n], row) => {
        const odd = row % 2;
        for (let j = 0; j < n; j++) one(75 + (j + odd / 2) * 930 / (n - 1 + odd), y + (j * 7 % 3) * 8, k, shirts[(j * 3 + row) % 7], i++);
      });
    },

    'sea-cable'(S, s) { // a fish finds the internet
      const { C, INK, white } = S, fin = '#ffd6a0';
      top(S, s, 107, 540);
      let wave = 'M-20 675';
      for (let x = -20; x < 1100; x += 80) wave += ` Q${x + 20} 651 ${x + 40} 675 T${x + 80} 675`;
      S.path(`${wave} V1235 H-20 Z`, { fill: '#a9dcf3', strokeWidth: 5, roughness: .6 });
      S.g(880, 633, 1, () => { S.line(0, 0, 0, -92, { strokeWidth: 5 }); S.path('M8 -88 L62 -14 H8 Z', { fill: white }); S.path('M-70 4 H76 L52 46 H-46 Z', { fill: white, strokeWidth: 5 }); });
      S.path('M-20 1130 Q180 1090 400 1132 T800 1124 T1100 1120 V1236 H-20 Z', { fill: '#ffe9bd', strokeWidth: 5, roughness: .8 });
      const cable = o => S.path('M-30 800 C70 860 40 1090 230 1122 C420 1150 620 1108 800 1130 C1010 1150 990 900 1110 800', { roughness: .3, disableMultiStroke: true, ...o });
      cable({ strokeWidth: 44 }); cable({ stroke: C.accent, strokeWidth: 30 }); cable({ stroke: white, strokeWidth: 5, strokeLineDash: [26, 30] });
      for (const [x, y, r] of [[300, 1126, 6], [560, 1124, -5], [800, 1128, 4]]) S.D.envelope(x, y, .72, r);
      for (const [x, h] of [[120, 120], [152, 80], [930, 110]]) S.path(`M${x} 1190 q-26 -${h / 3} 0 -${h / 2} t0 -${h / 2}`, { stroke: GREEN, strokeWidth: 9 });
      S.g(470, 900, 1.25, () => {
        S.path('M-118 0 L-196 -66 Q-172 0 -196 66 Z', { fill: fin, strokeWidth: 5 });
        S.path('M-30 -82 Q10 -138 62 -78 Z', { fill: fin, strokeWidth: 5 });
        S.path('M-130 0 C-70 -112 90 -118 146 0 C90 112 -70 108 -130 0 Z', { fill: '#ffb866', strokeWidth: 6 });
        S.path('M-22 14 Q-62 34 -40 62 Q-8 58 -2 26', { fill: fin });
        S.circle(74, -26, 62, { fill: white, strokeWidth: 5 }); S.circle(82, -10, 26, { fill: INK });
        S.path('M50 -74 Q76 -92 102 -74', { strokeWidth: 6 });
        S.ellipse(118, 34, 20, 26, { fill: '#8a3d10' });
      }, 14);
      S.D.bubble(800, 800, 310, 120, { left: true });
      S.label(800, 767, "what's this?", { w: 290, size: 46, bold: true });
      for (const [x, y, d] of [[180, 790, 26], [214, 746, 16], [172, 722, 12]]) S.circle(x, y, d, { fill: white, strokeWidth: 3 });
    },
  };

  window.SCENES = SCENES;
})();
