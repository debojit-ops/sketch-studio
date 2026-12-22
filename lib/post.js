// What a post is: the JSON schema the AI fills in, and the rules plain code can check.

export const ICONS = ['phone', 'server', 'lock', 'key', 'envelope', 'person', 'laptop', 'page', 'robot', 'ghost', 'eye', 'house',
  'wifi', 'tower', 'database', 'cloud', 'clock', 'coin', 'pin', 'gear', 'bulb', 'search', 'chip', 'folder', 'warning', 'chat',
  'battery', 'battery-low', 'headphones', 'satellite', 'card',
  'users', 'globe', 'browser', 'balancer', 'bolt', 'queue', 'shield', 'swap', 'chart'];

// For each layout: required fields, [min, max] item counts, and max characters per text.
export const LAYOUTS = {
  hook:    { use: 'first slide', need: ['title', 'text', 'icons'], counts: { icons: [1, 2] }, max: { title: 42, text: 80 } },
  quiz:    { use: 'first slide of a code puzzle; exactly one option is the real output', need: ['title', 'code', 'options', 'output'], counts: { options: [3, 3] }, max: { title: 24 } },
  idea:    { use: 'explain one thing with 1-3 labelled drawings; connected=true draws arrows between them', need: ['title', 'text', 'icons'], counts: { icons: [1, 3] }, max: { title: 40, text: 150, note: 130 } },
  flow:    { use: 'a journey in order', need: ['title', 'steps'], counts: { steps: [3, 5] }, max: { title: 30 } },
  compare: { use: 'side-by-side table of a and b', need: ['title', 'a', 'b', 'rows'], counts: { rows: [3, 5] }, max: { title: 30, a: 14, b: 14 } },
  cards:   { use: '2-3 tips, reasons or uses', need: ['title', 'items'], counts: { items: [2, 3] }, max: { title: 40, note: 90 } },
  dos:     { use: 'good for / bad for', need: ['title', 'good_title', 'good', 'bad_title', 'bad'], counts: { good: [2, 3], bad: [2, 3] }, max: { title: 34, good_title: 26, bad_title: 26 } },
  code:    { use: 'Python code with its real output', need: ['title', 'code', 'output', 'text'], counts: {}, max: { title: 40, text: 130 } },
  say:     { use: 'last slide: the one thing to remember, then a question for comments', need: ['title', 'quote', 'question'], counts: {}, max: { title: 30, quote: 260, question: 95 } },
};
const ITEM_MAX = { label: 24, 'steps.title': 24, 'steps.text': 34, 'rows.name': 24, 'rows.a': 34, 'rows.b': 34, 'items.title': 30, 'items.text': 92, good: 36, bad: 36, options: 40 };

const str = { type: 'string' }, strs = { type: 'array', items: str };
const obj = props => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
export const POST_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['title', 'caption', 'hashtags', 'alt_text', 'slides'],
  properties: {
    title: str, caption: str, hashtags: strs, alt_text: str,
    slides: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['layout', 'title'], properties: {
      layout: { type: 'string', enum: Object.keys(LAYOUTS) },
      title: str, text: str, note: str,
      icons: { type: 'array', items: obj({ icon: { type: 'string', enum: ICONS }, label: str }) },
      connected: { type: 'boolean' },
      steps: { type: 'array', items: obj({ title: str, text: str, icon: { type: 'string', enum: ICONS } }) },
      a: str, b: str, rows: { type: 'array', items: obj({ name: str, a: str, b: str }) },
      items: { type: 'array', items: obj({ title: str, text: str }) },
      good_title: str, good: strs, bad_title: str, bad: strs,
      code: str, output: str, options: strs, quote: str, question: str,
    } } },
  },
};

const marks = s => s.replace(/(^|\s)(==|\*\*)(?=\s|$)/g, '$1~~'); // leaves out the operators == and ** when spaced
const plain = s => marks(s).replace(/==|\*\*/g, '');
const squash = s => s.replace(/\bthen\b/g, ' ').replace(/\s+/g, '');

export function validatePost(post, series) {
  const out = [], slides = post?.slides;
  if (!Array.isArray(slides)) return ['The post has no slides.'];
  if (slides.length < 5 || slides.length > 7) out.push(`There are ${slides.length} slides; use 5 to 7.`);
  for (const k of ['title', 'caption', 'alt_text']) if (!post[k]?.trim?.()) out.push(`"${k}" is missing.`);
  if (post.caption?.length > 300) out.push('The caption is over 300 characters. Keep one hook and one question.');
  if (!Array.isArray(post.hashtags) || post.hashtags.length < 3 || post.hashtags.length > 5 || post.hashtags.some(h => !/^#?\w+$/.test(h))) out.push('Use 3 to 5 simple hashtags.');

  slides.forEach((s, i) => {
    const at = `Slide ${i + 1}`, L = LAYOUTS[s?.layout];
    if (!L) { out.push(`${at}: unknown layout "${s?.layout}".`); return; }
    for (const k of L.need) if (s[k] === undefined || s[k] === null || s[k].length === 0) out.push(`${at} (${s.layout}): "${k}" is missing.`);
    for (const [k, [lo, hi]] of Object.entries(L.counts)) if (Array.isArray(s[k]) && (s[k].length < lo || s[k].length > hi)) out.push(`${at}: "${k}" has ${s[k].length} entries; use ${lo} to ${hi}.`);
    const check = (text, max, where) => {
      if (typeof text !== 'string') { out.push(`${at}: ${where} must be text.`); return; }
      const n = plain(text).length;
      if (max && n > max) out.push(`${at}: ${where} is ${n} characters; the limit is ${max}.`);
      if (marks(text).split('==').length % 2 === 0 || marks(text).split('**').length % 2 === 0) out.push(`${at}: ${where} has an unclosed == or ** mark.`);
    };
    for (const [k, max] of Object.entries(L.max)) if (s[k]) check(s[k], max, `"${k}"`);
    for (const k of ['good', 'bad', 'options']) for (const x of L.counts[k] && s[k] || []) check(x, ITEM_MAX[k], `an entry in "${k}"`);
    for (const k of ['steps', 'rows', 'items']) for (const x of L.counts[k] && s[k] || [])
      for (const f of Object.keys(x)) if (f !== 'icon') check(x[f], ITEM_MAX[`${k}.${f}`], `"${f}" in "${k}"`);
    for (const x of [...(L.counts.icons && s.icons || []), ...(L.counts.steps && s.steps || [])]) {
      if (!ICONS.includes(x.icon)) out.push(`${at}: there is no "${x.icon}" drawing.`);
      if (x.label) check(x.label, ITEM_MAX.label, '"label"');
    }
    if (s.code && L.need.includes('code')) {
      const lines = s.code.replace(/\n+$/, '').split('\n');
      if (lines.length > 9) out.push(`${at}: the code has ${lines.length} lines; the limit is 9.`);
      if (lines.some(l => l.length > 40)) out.push(`${at}: a code line is over 40 characters.`);
    }
    if (s.layout === 'code' && s.code && s.output) {
      const printed = s.output.trimEnd().split('\n');
      if (s.code.trimEnd().split('\n').length + printed.length > 11) out.push(`${at}: code and output together are over 11 lines.`);
      if (printed.some(l => l.length > 40)) out.push(`${at}: an output line is over 40 characters.`);
    }
    if (s.layout === 'quiz' && Array.isArray(s.options) && s.output) {
      const right = s.options.filter(o => squash(o) === squash(s.output)).length;
      if (right !== 1) out.push(`${at}: exactly one option must be the real output, written with "then" between printed lines. ${right} match.`);
    }
  });

  if (slides.some(s => s?.layout === 'quiz')) out.push('No code puzzles: start with a "hook" slide instead of "quiz".');
  else if (slides[0]?.layout !== 'hook') out.push('The first slide must be "hook".');
  if (slides.at(-1)?.layout !== 'say') out.push('The last slide must be "say".');
  if (slides.slice(1).some(s => ['hook', 'quiz'].includes(s?.layout))) out.push('"hook" and "quiz" are only for the first slide.');
  if (slides.slice(0, -1).some(s => s?.layout === 'say')) out.push('"say" is only for the last slide.');
  if (series === 'vs' && !slides.some(s => s?.layout === 'compare')) out.push('This series needs a "compare" slide.');
  if (series === 'understand') { // what sets these posts apart: myths cleared up, and how to check what an AI tool says
    if (!slides.some(s => s?.layout === 'dos' && /fact/i.test(s.good_title ?? '') && /myth/i.test(s.bad_title ?? ''))) out.push('This series needs a "dos" slide with good_title "Fact" and bad_title "Myth".');
    if (!slides.some(s => s?.layout === 'cards' && /\bAI\b/.test(s.title ?? ''))) out.push('This series needs a "cards" slide titled "Check the AI" with 2 things to verify when an AI tool explains this topic.');
  }
  if (/https?:\/\/|www\.|@\w/i.test(JSON.stringify({ ...post, slides: slides.map(({ code, output, options, ...rest }) => rest) }))) out.push('Remove links and @mentions.');
  return out;
}

// Instagram allows 5 hashtags. Three come from the topic, because specific tags reach the right people; two are big ones people browse.
const BIG = {
  how: ['technology', 'computerscience', 'coding'], wonder: ['technology', 'didyouknow', 'computerscience'], hot: ['technology', 'technews', 'computerscience'],
  career: ['resume', 'placements', 'engineeringstudents'],
  understand: ['softwareengineering', 'programming', 'computerscience'],
  roadmap: ['roadmap', 'softwareengineering', 'learntocode'],
  vs: ['programming', 'computerscience', 'codinginterview'], interview: ['codinginterview', 'programming', 'computerscience'],
};
const WEAK = ['howitworks', 'techexplained', 'techfacts', 'placementprep'];
export function tagsOf(post, series) {
  const own = post.hashtags.map(h => h.replace('#', '').toLowerCase()), big = BIG[series] ?? BIG.how, special = own.filter(h => !big.includes(h) && !WEAK.includes(h));
  return [...new Set([...special.slice(0, 3), ...big.slice(0, 2), ...big, ...special, ...own])].slice(0, 5);
}

// A short caption that sends people to the website. Sources stay in post.json only: the owner doesn't want them in captions.
export function fullCaption(post, { series, website } = {}) {
  const who = ['vs', 'interview', 'career'].includes(series) ? '🎯 Preparing for interviews?' : '✏️ Want more like this?';
  const link = series === 'roadmap' ? `🗺️ The full roadmap, free, with steps to tick:\n👉 ${website}/roadmaps (link in bio)` : `${who} Free lessons with drawings and quizzes:\n👉 ${website} (link in bio)`;
  return [post.caption.trim(), website && link, tagsOf(post, series).map(h => `#${h}`).join(' ')].filter(Boolean).join('\n\n');
}
