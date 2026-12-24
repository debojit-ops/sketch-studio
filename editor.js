// Edit one post: slides on one side, plain text boxes on the other, redrawn while typing.
import { h, button, iconButton, icon, menu, dialog, drawSlide, ink, pills, slide, showHtml, ready, confirm } from './ui.js';
import { toggleMark } from './marks.js';
import { ICONS, LAYOUTS, validatePost } from './lib/post.js';

const NAMES = { hook: 'Opening', quiz: 'Code puzzle', idea: 'Idea with drawings', flow: 'Steps', compare: 'Comparison table', cards: 'Tips', dos: 'Good and bad', code: 'Python code', say: 'Closing line' };
const LABELS = { title: 'Title', text: 'Text', note: 'Note under the drawing', a: 'First thing', b: 'Second thing', good_title: 'Good heading', bad_title: 'Bad heading', code: 'Python code', output: 'What it prints', quote: 'Line to remember', question: 'Question for comments' };
const BLANK = {
  idea: { title: 'New slide', text: 'Explain one thing here.', icons: [{ icon: 'bulb', label: '' }] },
  flow: { title: 'How it goes', steps: [1, 2, 3].map(n => ({ title: `Step ${n}`, text: 'What happens', icon: 'gear' })) },
  compare: { title: 'Side by side', a: 'First', b: 'Second', rows: [1, 2, 3].map(() => ({ name: 'Point', a: 'This', b: 'That' })) },
  cards: { title: 'Remember these', items: [1, 2].map(() => ({ title: 'Tip', text: 'Why it helps' })) },
  dos: { title: 'When to use it', good_title: 'Good for', good: ['One use', 'Another use'], bad_title: 'Not for', bad: ['One case', 'Another case'] },
  code: { title: 'Try it', code: 'print("hello")', output: 'hello', text: 'What this shows.' },
};
const spot = { id: null, at: 0, tab: 'slide' }; // where you were, so saving does not jump back to the first slide
const clone = x => structuredClone(x);
const pretty = s => s.replace(/_/g, ' ');

export function editor({ entry, lookOf, locked, jobs, onSave, onAsk, onPostNow, onBack, link }) {
  const key = `draft-${entry.id}`, original = JSON.stringify(entry.post);
  let saved; try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* no draft */ }
  let post = saved?.from === original ? saved.post : clone(entry.post);
  if (spot.id !== entry.id) Object.assign(spot, { id: entry.id, at: 0, tab: 'slide' });
  let at = Math.min(spot.at, post.slides.length - 1);
  const past = [];
  let typing = 0;

  const big = h('div', { class: 'sheet big', role: 'img' }), strip = h('ol', { class: 'strip' }), form = h('div', { class: 'fields' }), issues = h('div', { class: 'issues', role: 'status' }), bar = h('div', { class: 'editbar' });
  const where = h('p', { class: 'where' }), look = () => dialog(`Slide ${at + 1}`, () => h('div', {}, slide(lookOf(post), at)));
  const changed = () => JSON.stringify(post) !== original;

  function remember() { // one undo step per burst of typing
    if (Date.now() - typing > 900) past.push(clone(post));
    if (past.length > 60) past.shift();
    typing = Date.now();
  }
  const edit = (fn, { redraw = false } = {}) => { if (redraw) typing = 0; remember(); fn(); if (redraw) typing = 0; store(); paint(); if (redraw) fields(); };
  function store() { if (changed()) localStorage.setItem(key, JSON.stringify({ from: original, post })); else localStorage.removeItem(key); }

  let frame;
  function paint() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(async () => {
      await ready;
      spot.at = at; where.textContent = `Slide ${at + 1} of ${post.slides.length}`;
      const look = lookOf(post), now = drawSlide(look, at), words = validatePost(post, entry.series);
      showHtml(big, now.html);
      big.setAttribute('aria-label', `Slide ${at + 1} of ${post.slides.length}`);
      const all = [...words, ...now.problems.map(p => `Slide ${at + 1}: ${friendly(p)}`)];
      issues.replaceChildren(...(all.length ? [h('p', {}, icon('alert'), h('strong', {}, all.length === 1 ? 'One thing to fix' : `${all.length} things to fix`)), h('ul', {}, all.slice(0, 6).map(x => h('li', {}, x)))] : []));
      thumbs(look); tools(words.length > 0);
    });
  }
  const friendly = p => (/collides/.test(p) ? 'two texts overlap. Shorten one.' : /outside margin|too wide|overflows/.test(p) ? 'a text is too long for its place.' : `${p}.`);

  function thumbs(look) {
    strip.replaceChildren(...post.slides.map((s, i) => h('li', {},
      h('button', { type: 'button', class: 'thumb', 'aria-current': i === at ? 'true' : undefined, 'aria-label': `Slide ${i + 1}, ${NAMES[s.layout]}`, onclick: () => { at = i; paint(); fields(); } }, slide(look, i, '')))));
  }

  function tools(blocked) {
    bar.replaceChildren(...[
      iconButton('Undo', 'undo', () => { post = past.pop(); at = Math.min(at, post.slides.length - 1); typing = 0; store(); paint(); fields(); }, { disabled: !past.length }),
      button('Save changes', async e => {
        e.currentTarget.disabled = true;
        const sent = JSON.stringify(post);
        if (!await onSave(clone(post))) return paint();
        // Anything typed since then is a newer draft, so it stays.
        if (JSON.parse(localStorage.getItem(key) ?? 'null')?.from !== sent) localStorage.removeItem(key);
      }, { kind: 'main', disabled: locked || blocked || !changed() }),
      link && h('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, 'See on Instagram'),
      !link && button('Post now', () => onPostNow(), { icon: 'send', disabled: locked || changed(), title: changed() ? 'Save your changes first' : undefined }),
      menu('More for this post', [
        changed() && ['Throw away my changes', async () => { if (await confirm('Throw away your changes?', 'The post goes back to how it was last saved.', 'Throw away', 'danger')) { past.push(clone(post)); post = clone(entry.post); at = Math.min(at, post.slides.length - 1); store(); paint(); fields(); } }, 'danger'],
        ['Copy caption', () => navigator.clipboard.writeText(entry.caption)],
      ])].filter(Boolean));
  }

  // ---- text boxes ----
  let n = 0;
  function text(label, value, set, { max, long, mono, marks } = {}) {
    const id = `f${++n}`, count = h('span', { class: 'count' });
    const size = v => { const used = v.replace(/==|\*\*/g, '').length; count.textContent = max ? `${used} of ${max}` : ''; count.classList.toggle('over', !!max && used > max); };
    const box = h(long ? 'textarea' : 'input', { id, value: value ?? '', disabled: locked, class: mono ? 'mono' : '', rows: long ? (mono ? 6 : 3) : undefined, spellcheck: mono ? 'false' : 'true',
      oninput: e => { const v = e.target.value; size(v); edit(() => set(v)); } });
    size(value ?? '');
    const mark = (name, sign, kind) => h('button', { type: 'button', class: `mark ${kind}`, 'aria-label': `${name} the chosen words`, onpointerdown: e => e.preventDefault(), onclick: () => {
      const r = toggleMark(box.value, box.selectionStart, box.selectionEnd, sign);
      if (r.text !== box.value) { box.value = r.text; size(r.text); typing = 0; edit(() => set(r.text)); typing = 0; }
      box.focus(); box.setSelectionRange(r.from, r.to);
    } }, name);
    return h('div', { class: 'field' }, h('label', { for: id }, label, count), box, marks && !locked && h('div', { class: 'marks' }, mark('Highlight', '==', 'hl'), mark('Colour', '**', 'ac')));
  }
  function pick(label, value, options, set) {
    const id = `f${++n}`;
    return h('div', { class: 'field' }, h('label', { for: id }, label), h('select', { id, disabled: locked, onchange: e => edit(() => set(e.target.value)) }, options.map(([v, name]) => h('option', { value: v, ...(v === value && { selected: true }) }, name))));
  }
  const named = i => pretty(i.replace('-', ' '));
  const drawing = (value, set) => {
    const theme = lookOf(post).theme, id = `f${++n}`;
    const show = v => [ink(v, theme), h('span', {}, named(v))];
    const b = h('button', { type: 'button', id, class: 'pick-ink', disabled: locked, 'aria-label': `Drawing: ${named(value)}. Change it`, onclick: async () => {
      const got = await dialog('Choose a drawing', close => h('div', { class: 'inks' }, ICONS.map(i => h('button', { type: 'button', 'aria-pressed': String(i === value), onclick: () => close(i) }, show(i)))), { wide: true });
      if (got && got !== value) { value = got; b.replaceChildren(...show(got)); b.setAttribute('aria-label', `Drawing: ${named(got)}. Change it`); edit(() => set(got)); }
      b.focus();
    } }, show(value));
    return h('div', { class: 'field' }, h('label', { for: id }, 'Drawing'), b);
  };

  // A list with add and remove, kept inside the layout's limits
  function group(title, list, [lo, hi], blank, row) {
    return h('fieldset', {}, h('legend', {}, title),
      list.map((x, i) => h('div', { class: 'row' }, row(x, i), list.length > lo && !locked && iconButton(`Remove ${title.toLowerCase()} ${i + 1}`, 'close', () => edit(() => list.splice(i, 1), { redraw: true })))),
      list.length < hi && !locked && button('Add', () => edit(() => list.push(clone(blank)), { redraw: true }), { icon: 'plus', kind: 'quiet' }));
  }

  function fields() {
    const s = post.slides[at], L = LAYOUTS[s.layout], last = post.slides.length - 1, max = k => L.max[k], out = [];
    for (const k of ['title', 'text', 'a', 'b', 'code', 'output', 'quote', 'question', 'note']) {
      if (!L.need.includes(k) && !(k === 'note' && L.max.note)) continue;
      out.push(text(LABELS[k], s[k], v => { if (v || L.need.includes(k)) s[k] = v; else delete s[k]; }, { max: max(k), long: ['text', 'quote', 'note', 'code', 'output'].includes(k), mono: ['code', 'output'].includes(k), marks: ['title', 'text', 'quote', 'question', 'note'].includes(k) }));
    }
    const c = L.counts;
    if (s.scene) out.push(h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: true, disabled: locked, onchange: () => edit(() => { delete s.scene; }, { redraw: true }) }), 'Use the big drawing made for this post'));
    else if (c.icons) out.push(group('Drawings', s.icons, c.icons, { icon: 'bulb', label: '' }, x => [drawing(x.icon, v => { x.icon = v; }), text('Label', x.label, v => { x.label = v; }, { max: 24 })]));
    if (s.layout === 'idea' && s.icons.length > 1) out.push(h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: !!s.connected, disabled: locked, onchange: e => edit(() => { s.connected = e.target.checked; }) }), 'Draw arrows between the drawings'));
    if (c.steps) out.push(group('Steps', s.steps, c.steps, { title: 'Next', text: 'What happens', icon: 'gear' }, x => [text('Step', x.title, v => { x.title = v; }, { max: 24 }), text('What happens', x.text, v => { x.text = v; }, { max: 34 }), drawing(x.icon, v => { x.icon = v; })]));
    if (c.rows) out.push(group('Rows', s.rows, c.rows, { name: 'Point', a: 'This', b: 'That' }, x => [text('Point', x.name, v => { x.name = v; }, { max: 24 }), text(s.a || 'First', x.a, v => { x.a = v; }, { max: 34 }), text(s.b || 'Second', x.b, v => { x.b = v; }, { max: 34 })]));
    if (c.items) out.push(group('Tips', s.items, c.items, { title: 'Tip', text: 'Why it helps' }, x => [text('Tip', x.title, v => { x.title = v; }, { max: 30 }), text('Why', x.text, v => { x.text = v; }, { max: 92, long: true })]));
    if (c.good) for (const k of ['good', 'bad']) out.push(text(LABELS[`${k}_title`], s[`${k}_title`], v => { s[`${k}_title`] = v; }, { max: 26 }), group(k === 'good' ? 'Good points' : 'Bad points', s[k], c[k], 'New point', (x, i) => text(`Point ${i + 1}`, x, v => { s[k][i] = v; }, { max: 36 })));
    if (c.options) out.push(group('Answers (one must be right)', s.options, c.options, '', (x, i) => text('ABC'[i], x, v => { s.options[i] = v; }, { max: 40 })));

    const middle = at > 0 && at < last, swap = d => edit(() => { [post.slides[at], post.slides[at + d]] = [post.slides[at + d], post.slides[at]]; at += d; }, { redraw: true });
    const ask = h('textarea', { id: 'ask', rows: 2, maxlength: 400, placeholder: 'For example: use a train ticket as the comparison' });
    const add = h('select', { id: 'add', 'aria-label': 'Kind of slide to add' }, Object.keys(BLANK).map(k => h('option', { value: k }, NAMES[k])));
    const panes = {
      slide: () => [h('div', { class: 'slide-head' }, h('h2', {}, `Slide ${at + 1}`), h('p', {}, NAMES[s.layout]),
        !locked && h('span', { class: 'tools' }, iconButton('Move slide earlier', 'left', () => swap(-1), { disabled: !middle || at === 1 }), iconButton('Move slide later', 'right', () => swap(1), { disabled: !middle || at === last - 1 }),
          iconButton('Remove slide', 'bin', () => edit(() => { post.slides.splice(at, 1); }, { redraw: true }), { disabled: !middle || post.slides.length <= 5 }))), ...out,
      !locked && post.slides.length < 7 && h('div', { class: 'inline' }, h('label', { for: 'add' }, 'Add a slide after this one'), add, button('Add slide', () => edit(() => { const to = Math.min(at + 1, last); post.slides.splice(to, 0, { layout: add.value, ...clone(BLANK[add.value]) }); at = to; }, { redraw: true }), { icon: 'plus' }))],
      caption: () => [text('Caption', post.caption, v => { post.caption = v; }, { max: 300, long: true }),
        text('Hashtags', post.hashtags.join(' '), v => { post.hashtags = v.split(/[\s,#]+/).filter(Boolean); }),
        text('Description for blind readers', post.alt_text, v => { post.alt_text = v; }, { long: true })],
      ai: () => [changed() && h('div', { class: 'banner' }, icon('alert'), h('p', {}, 'Save your changes first. The AI works on the saved post.')),
        h('div', { class: 'ask' }, h('label', { for: 'ask' }, `What should change on slide ${at + 1}?`), ask,
          button('Rewrite this slide', () => { if (ask.value.trim().length < 3) return ask.focus(); onAsk({ do: 'revise', id: entry.id, slide: at + 1, say: ask.value.trim() }); ask.value = ''; }, { disabled: changed() })),
        h('div', { class: 'ask' }, h('strong', {}, 'Check the facts again'), h('p', { class: 'hint' }, 'A different AI looks up every claim in this post. Do this after you change a fact.'), button('Check the facts', () => onAsk({ do: 'recheck', id: entry.id }), { disabled: changed() }))],
    };
    if (locked && spot.tab === 'ai') spot.tab = 'slide';
    form.replaceChildren(...panes[spot.tab]().filter(Boolean));
  }

  const notes = [
    locked && (entry.posted ? 'This post is already on Instagram, so it can no longer be changed here.' : 'This post can\'t be changed right now.'),
    jobs.length && 'The AI is working on this post. Changes you save now may be replaced.',
    entry.unchecked && !locked && 'You changed this post, so its facts have not been checked again.',
    ...(entry.concerns ?? []).map(x => `Fact problem: ${x}`),
  ].filter(Boolean);
  paint(); fields();
  return h('section', { class: 'editor' },
    h('header', { class: 'edit-head' }, iconButton('Back', 'left', onBack), h('h1', {}, entry.topic), bar),
    notes.length > 0 && h('div', { class: 'banner warn' }, icon('alert'), h('div', {}, notes.map(x => h('p', {}, x)))),
    h('div', { class: 'edit-grid' }, h('div', { class: 'stage' }, h('button', { type: 'button', class: 'zoom', 'aria-label': 'See this slide larger', onclick: look }, big), h('div', { class: 'reelside' }, where, strip)),
      h('div', { class: 'panel' }, issues, pills('What to edit', [['slide', 'Slide'], ['caption', 'Caption'], ...(locked ? [] : [['ai', 'Ask the AI']])], spot.tab, t => { spot.tab = t; fields(); }, 'tabs'), form)));
}
