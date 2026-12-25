// Browser-side: one big drawing for the opening slide, made for one post. A "hook" slide with scene: "<name>" shows it instead of its icons.
(() => {
  // A real QR code for the website (version 3, level H), one number per row of 29 squares. Capitals keep it small; the address opens the same.
  const QR = [533139327, 273164097, 391157341, 391765341, 391107933, 273506881, 534074751, 19456, 57594380, 287167984, 375911203, 279908087, 510574043, 237228906, 410356733, 168246317, 407665424, 470199754, 450314847, 520492744, 535737847, 1153310, 533727070, 272958747, 391408126, 391786922, 391111895, 273226376, 533363742];
  const GREEN = '#178a55', RED = '#d22f4d';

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

    'shop-window'(S, s) {
      const { C, INK, white } = S; top(S, s, 128, 520);
      S.path('M-20 1140 H1100 V1236 H-20 Z', { fill: '#e9e4d6', strokeWidth: 5, roughness: .6 });
      S.box(110, 640, 860, 502, { r: 6, fill: C.hl, strokeWidth: 6 });
      S.box(160, 735, 540, 340, { r: 6, fill: white, strokeWidth: 6 }); // the window
      S.box(750, 735, 170, 405, { r: 6, fill: C.tint, strokeWidth: 6 }); S.circle(778, 955, 18, { fill: INK });
      S.box(770, 790, 130, 70, { r: 8, fill: white }); S.label(835, 798, 'OPEN', { w: 128, size: 40, bold: true, color: GREEN });
      for (let i = 0; i < 9; i++) { const x = 80 + i * 102; S.path(`M${x + 22 - i * 5} 560 H${x + 119 - i * 5} L${x + 104} 665 Q${x + 52} 722 ${x} 665 Z`, { fill: i % 2 ? white : C.accent, strokeWidth: 5, roughness: .7 }); }
      // the profile on show
      S.path('M430 738 L270 1070 H590 Z', { fill: '#fff3b8', stroke: 'none' });
      S.box(250, 775, 360, 250, { r: 16, fill: white, strokeWidth: 5 }); S.path('M252 790 Q252 777 268 777 H592 Q608 777 608 790 V840 H252 Z', { fill: C.hl, strokeWidth: 3 });
      S.circle(322, 852, 96, { fill: white, strokeWidth: 5 }); for (const k of [-15, 15]) S.circle(322 + k, 846, 8, { fill: INK, strokeWidth: 3 }); S.path('M303 866 Q322 886 341 866', { strokeWidth: 4 });
      S.label(488, 850, 'your name', { w: 230, size: 44, bold: true });
      S.line(280, 930, 575, 930, { strokeWidth: 7, stroke: '#9a9fae' }); S.line(280, 962, 540, 962, { strokeWidth: 7, stroke: '#9a9fae' }); S.line(280, 994, 460, 994, { strokeWidth: 7, stroke: '#9a9fae' });
      S.path('M380 1026 L350 1072 M480 1026 L510 1072', { strokeWidth: 6 });
      // people looking in, seen from behind
      for (const [x, k, f] of [[215, 1, '#86c0ff'], [640, 1.12, '#ffd84d']]) S.g(x, 1090, k, () => { S.path('M-88 130 Q-90 0 0 -2 Q90 0 88 130 Z', { fill: f, strokeWidth: 5 }); S.circle(0, -48, 104, { fill: INK }); });
    },
    'fast-container'(S, s) {
      const { C, INK, white } = S; top(S, s, 122, 520);
      S.line(-10, 1140, 1090, 1140, { strokeWidth: 6 });
      // the virtual machine: a whole computer, still waking up
      S.box(70, 640, 430, 330, { r: 24, fill: white, strokeWidth: 7 }); S.box(100, 670, 370, 260, { r: 12, fill: C.tint, strokeWidth: 4 });
      for (const k of [-60, 60]) S.path(`M${285 + k - 28} 752 Q${285 + k} 776 ${285 + k + 28} 752`, { strokeWidth: 7 }); S.circle(285, 806, 24, { strokeWidth: 6 });
      S.box(140, 858, 290, 40, { r: 18, fill: white }); S.box(145, 863, 62, 30, { r: 13, fill: C.accent, strokeWidth: 2 });
      S.path('M245 972 L230 1030 H340 L325 972 Z', { fill: white, strokeWidth: 6 }); S.box(90, 1030, 390, 108, { r: 14, fill: C.hl, strokeWidth: 6 }); S.line(130, 1084, 330, 1084, { strokeWidth: 5 }); S.circle(425, 1084, 26, { fill: '#ffd84d' });
      S.t(505, 560, 60, 'z', { size: 60, bold: true }); S.t(552, 490, 70, 'Z', { size: 84, bold: true });
      // the container: already running
      for (const [y, w] of [[790, 90], [850, 130], [910, 80]]) S.line(590 - w / 2, y, 590 + w / 2, y, { stroke: C.accent, strokeWidth: 8 });
      S.g(830, 860, 1, () => {
        S.path('M-62 92 L-120 160 L-176 138 M52 92 L112 168 L84 244 H132', { strokeWidth: 13, roughness: .6 }); S.path('M-176 138 L-190 178', { strokeWidth: 13, roughness: .6 });
        S.path('M-148 0 L-196 52 M150 -4 L200 -50', { strokeWidth: 12, roughness: .6 });
        S.box(-150, -104, 300, 200, { r: 8, fill: C.accent, strokeWidth: 7 });
        for (const x of [-118, -88, 88, 118]) S.line(x, -84, x, 76, { stroke: white, strokeWidth: 6 });
        for (const k of [-32, 32]) { S.circle(k, -22, 44, { fill: white, strokeWidth: 4 }); S.circle(k + 8, -20, 16, { fill: INK }); } S.path('M-34 26 Q0 74 34 26 Z', { fill: white, strokeWidth: 5 });
      }, 7);
      S.label(285, 1158, 'virtual machine', { w: 420, size: 48, bold: true }); S.label(810, 1158, 'container', { w: 380, size: 48, bold: true });
    },
    'jam-ahead'(S, s) {
      const { C, INK, white } = S; top(S, s, 110, 480);
      S.path('M-20 520 Q300 500 560 520 T1100 512 V1236 H-20 Z', { fill: C.tint, strokeWidth: 4 });
      const road = 'M170 1290 C170 1080 330 1030 560 1000 C860 960 980 900 940 780 C900 660 640 690 420 680 C250 672 190 640 180 500', way = (o, d = road) => S.path(d, { roughness: .2, disableMultiStroke: true, ...o });
      S.g(0, 0, 1, () => {
        way({ strokeWidth: 156 }); way({ stroke: '#cfd4de', strokeWidth: 142 });
        way({ stroke: '#ff9aa8', strokeWidth: 142 }, 'M930 748 C880 670 640 690 420 680 C360 677 312 670 276 656');
        way({ stroke: white, strokeWidth: 7, strokeLineDash: [34, 30] });
      });
      S.path('M-20 1236 H1100 V1360 H-20 Z', { fill: '#fdfaf1', stroke: 'none', roughness: 0 });
      for (const [x, y, k] of [[90, 900, 1], [660, 850, .8], [470, 860, 1], [1010, 1120, 1.1]]) S.g(x, y, k, () => { S.line(0, 20, 0, 62, { strokeWidth: 9 }); S.circle(0, -14, 84, { fill: C.hl }); });
      const car = (x, y, r, fill, k = 1) => S.g(x, y, k, () => { S.box(-62, -36, 124, 72, { r: 22, fill, strokeWidth: 5 }); S.box(-22, -27, 50, 54, { r: 10, fill: white }); S.line(56, -22, 56, -14, { strokeWidth: 7, stroke: '#ffb400' }); S.line(56, 14, 56, 22, { strokeWidth: 7, stroke: '#ffb400' }); }, r);
      const jam = [[345, 676, 184], [492, 684, 181], [640, 687, 181], [785, 697, 188]];
      jam.forEach(([x, y, r], i) => { car(x, y, r, ['#ffd84d', '#86c0ff', white, '#ffb066'][i]); for (const a of [26, 46]) S.path(`M${x - a} ${y - 46 - a * .5} Q${x} ${y - 46 - a * 1.5} ${x + a} ${y - 46 - a * .5}`, { stroke: RED, strokeWidth: 7 }); });
      car(430, 1022, -14, GREEN, 1.25);
      S.D.bubble(640, 1140, 230, 100, { left: true }); S.label(640, 1108, 'you', { w: 200, size: 48, bold: true });
    },
  };

  window.SCENES = SCENES;
})();
