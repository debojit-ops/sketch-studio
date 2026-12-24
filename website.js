// The website's part of the Studio: is it working, its lessons, and what comes next
import { h, button, confirm, dialog, icon, longList, menu, pills } from './ui.js';

export const SECTIONS = { interview: 'Crack the interview', career: 'Get hired', vs: 'This vs That', how: 'How does it work?', wonder: 'Ever wondered?' }, THEME = { interview: 'orange', career: 'purple', vs: 'blue', how: 'green', wonder: 'yellow' };
const nameOf = s => SECTIONS[s] ?? (s === 'hot' ? 'Hot right now' : s);
const tag = s => h('span', { class: `tag ${THEME[s] ?? 'red'}` }, nameOf(s)), INDIA = { timeZone: 'Asia/Kolkata' }, clockOf = t => new Date(t).toLocaleTimeString('en-IN', { ...INDIA, hour: 'numeric', minute: '2-digit' });
const search = { lessons: '', topics: '' }, only = { lessons: '' }, unfolded = new Set(), EXAMPLES = ['vpn', 'python-is-vs-equals'];

// The same rules as scripts/plan.mjs in the website's project: quicker while roadmap steps are left, quiet from midnight to 5 am in India. GitHub looks a few minutes past each hour.
const usual = (live, steps) => (steps ? 14 : live >= 150 ? 2 : 10), every = (w, live, steps) => (w.control.perDay ? 1440 / w.control.perDay : steps ? 90 : live >= 150 ? 720 : 144) * 60_000;
function nextLesson(w, live, steps) {
  const HOUR = 3600_000, PAST = 33 * 60_000, e = every(w, live, steps), last = Math.max(...w.index.map(l => Date.parse(l.posted))), t = Math.max((Math.floor(last / e) + 1) * e, Date.now()), quiet = x => new Date(x - 10 * 60_000 + 330 * 60_000).getUTCHours() < 5;
  let at = Math.ceil((t - PAST) / HOUR) * HOUR + PAST; while (quiet(at)) at += HOUR;
  return at;
}
let allNews = false;

export function websiteScreens({ w, run, site, ask, ago, many, sending, redraw }) {
  if (w.error) return { site: w.error, lessons: w.error, topics: w.error };
  const live = w.index.filter(l => !l.hidden), down = w.index.filter(l => l.hidden), used = new Set(w.index.map(l => l.topic.toLowerCase())), waiting = w.topics.filter(t => !used.has(t.title.toLowerCase()) && (w.missed[t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')]?.tries ?? 0) < 2), url = l => `https://${site}/s/${l.slug}/`;
  const note = sending && h('div', { class: 'banner' }, icon('send'), h('p', {}, 'Carrying out your request. It takes 1 to 3 minutes, and you can keep working.'));
  const stepsLeft = waiting.filter(t => t.roadmap).length, pace = w.control.perDay ?? usual(live.length, stepsLeft);
  const fix = async l => { const box = h('textarea', { rows: 4, id: 'fix-say', maxlength: 600, placeholder: 'For example: explain the second part more simply' }), say = await dialog('Fix this lesson', close => h('div', {}, h('p', {}, l.title), h('div', { class: 'field' }, h('label', { for: 'fix-say' }, 'What should change?'), box), h('p', { class: 'hint' }, 'The AI rewrites it and another AI checks the facts. If the check fails, the old lesson stays.'), h('footer', {}, button('Cancel', () => close()), button('Send', () => close(box.value.trim()), { kind: 'main' })))); if (say) ask({ do: 'fix', slug: l.slug, say }); };
  const hide = async l => { if (await confirm('Take this lesson down?', `“${l.title}” disappears from the website. You can bring it back later.`, 'Take down', 'danger')) ask({ do: 'hide', slug: l.slug }); };
  const row = l => h('li', { class: 'lesson' }, h('div', {}, h('h3', {}, l.hidden ? l.title : h('a', { href: url(l), target: '_blank', rel: 'noopener' }, l.title)), h('p', {}, tag(l.series), h('span', { class: 'state' }, l.hidden ? 'Taken down' : `${ago(l.posted)}${l.written ? ', changed since' : ''}`))),
    h('div', { class: 'acts' }, l.hidden ? button('Bring back', () => ask({ do: 'show', slug: l.slug }), { disabled: sending }) : [menu(`More for ${l.title}`, [['Open on the website', () => window.open(url(l), '_blank', 'noopener')], !sending && ['Fix with AI', () => fix(l)], !EXAMPLES.includes(l.slug) && !sending && ['Take down', () => hide(l), 'danger']])]));
  const find = (key, label, show) => h('input', { type: 'search', 'aria-label': label, placeholder: label, value: search[key], oninput: e => { search[key] = e.target.value; show(); } });
  const sections = list => [...new Set([...Object.keys(SECTIONS), ...list.map(x => x.series)])].map(k => [k, nameOf(k), list.filter(x => x.series === k).length]).filter(([, , n]) => n);
  return {
    site: () => {
      const bad = run?.conclusion === 'failure', busy = run && run.status !== 'completed', paused = w.control.paused, left = 150 - live.length, news = w.control.log.slice(0, allNews ? 12 : 4);
      // Yours first, then roadmap steps, with an everyday topic after every 4 of them
      const isStep = l => w.topics.some(t => t.roadmap && t.title === l.topic), latest = [...w.index].sort((a, b) => b.posted.localeCompare(a.posted)).slice(0, 4), next = waiting.find(t => t.first && !t.roadmap) ?? (latest.length === 4 && latest.every(isStep) ? null : waiting.find(t => t.first && t.roadmap));
      const speed = h('select', { id: 'pace', disabled: sending, onchange: e => ask({ do: 'pace', perDay: e.target.value ? +e.target.value : null }) }, h('option', { value: '', ...(!w.control.perDay && { selected: true }) }, `Usual pace (about ${usual(live.length, stepsLeft)} a day)`), [1, 2, 3, 4, 6, 8, 10, 12].map(n => h('option', { value: n, ...(w.control.perDay === n && { selected: true }) }, `${n} a day`)));
      return [h('header', { class: 'head' }, h('h1', {}, 'Website'), h('div', { class: 'tools' }, h('a', { class: 'btn', href: `https://${site}`, target: '_blank', rel: 'noopener' }, 'Open website', icon('out')), button(paused ? 'Resume' : 'Pause', async () => { if (paused || await confirm('Pause new lessons?', 'The website stays online. No new lessons are written until you resume.', 'Pause')) ask({ do: paused ? 'resume' : 'pause' }); }, { icon: paused ? 'play' : 'pause', disabled: sending }))), note,
        bad && h('div', { class: 'banner warn' }, icon('alert'), h('p', {}, h('strong', {}, 'The last update failed. '), 'The website stays online with the lessons it has, and the next run tries again. ', h('a', { href: run.html_url, target: '_blank', rel: 'noopener' }, 'See what went wrong'))),
        paused && h('div', { class: 'banner warn' }, icon('pause'), h('p', {}, h('strong', {}, 'New lessons are paused. '), 'The website stays online.')),
        h('div', { class: 'two-col' },
          h('div', { class: 'stack' },
            h('section', { class: 'card' }, h('h2', {}, left > 0 ? `${live.length} of 150 lessons` : many(live.length, 'lesson')), left > 0 && h('div', { class: 'goalbar', role: 'progressbar', 'aria-label': 'Lessons live', 'aria-valuemin': 0, 'aria-valuemax': 150, 'aria-valuenow': live.length }, h('i', { style: `width:${live.length / 1.5}%` })),
              h('p', { class: 'hint' }, left <= 0 ? 'The goal of 150 is reached.' : paused ? `${left} to go.` : `${left} to go, about ${many(Math.ceil(left / pace), 'day')} at this pace.`)),
            !paused && h('section', { class: 'card' }, h('p', { class: 'hint' }, busy ? 'The website is being updated now' : `Next lesson, around ${clockOf(nextLesson(w, live.length, stepsLeft))}`), h('h2', {}, next ? next.title : waiting.length ? 'An everyday topic' : 'New ideas are found first'), next && h('p', {}, tag(next.series)), h('a', { class: 'btn', href: '#topics' }, `See all ${waiting.length} topics`)),
            w.control.log.length > 0 && h('section', {}, h('h2', {}, 'What happened'), h('ul', { class: 'activity' }, news.map(a => h('li', { class: a.ok ? '' : 'bad' }, icon(a.ok ? 'check' : 'alert'), h('p', {}, a.text), h('time', { datetime: a.at }, ago(a.at))))), w.control.log.length > 4 && button(allNews ? 'Show less' : 'Show more', () => { allNews = !allNews; redraw(); }, { kind: 'quiet' }))),
          h('div', { class: 'stack' },
            h('section', { class: 'card' }, h('h2', {}, 'Status'), h('ul', { class: 'facts' }, h('li', {}, h('span', {}, 'Last update'), h('strong', {}, busy ? 'Running now' : run ? `${bad ? 'Failed' : 'Worked'}, ${ago(run.updated_at)}` : 'Not known')), h('li', {}, h('span', {}, 'Newest lesson'), live[0] ? h('a', { href: url(live[0]), target: '_blank', rel: 'noopener' }, live[0].title) : h('strong', {}, 'None')))),
            h('section', { class: 'card' }, h('h2', {}, h('label', { for: 'pace' }, 'Lessons a day')), speed, h('p', { class: 'hint' }, 'The usual pace is about 14 a day while roadmap steps are left, then 10 until there are 150, then 2. Nothing is written from midnight to 5 am. Very many quick pages can hurt how Google sees the website.'))))];
    },
    lessons: () => {
      const results = h('div', { class: 'results' }), group = l => (l.hidden ? 'down' : l.series), chosen = w.index.some(l => group(l) === only.lessons) ? only.lessons : '';
      const show = pick => { const q = search.lessons.toLowerCase(), list = (pick === 'down' ? down : live).filter(l => (!pick || group(l) === pick) && `${l.title} ${l.topic} ${SECTIONS[l.series]}`.toLowerCase().includes(q));
        results.replaceChildren(...(list.length ? longList(`lessons ${pick}`, list, row, { class: 'lesson-list' }) : [h('div', { class: 'empty' }, h('p', {}, search.lessons ? `Nothing matches "${search.lessons}".` : 'Lessons appear here once they are written.'))])); };
      show(chosen); only.lessons = chosen;
      return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Lessons'), h('p', {}, `${many(live.length, 'lesson')} on the website, newest first.`)), find('lessons', 'Search lessons', () => show(only.lessons))), note,
        h('div', { class: 'list-page' }, pills('Section', [['', 'All', live.length], ...sections(live), ...(down.length ? [['down', 'Taken down', down.length]] : [])], chosen, k => { only.lessons = k; show(k); }), results)];
    },
    topics: () => {
      const add = async () => {
        const title = h('input', { id: 'topic-title', maxlength: 70, placeholder: 'What is Docker, explained simply' }), series = h('select', { id: 'topic-series' }, Object.entries(SECTIONS).map(([k, n]) => h('option', { value: k }, n))), problem = h('p', { class: 'error', role: 'alert' });
        const got = await dialog('Add a topic', close => h('form', { class: 'topic-form', onsubmit: e => { e.preventDefault(); const t = title.value.trim(); if (t.length < 8) { problem.textContent = 'Use at least 8 letters, so the AI knows what you mean.'; return title.focus(); } close({ title: t, series: series.value }); } },
          h('div', { class: 'field' }, h('label', { for: 'topic-title' }, 'Topic'), title, problem), h('div', { class: 'field' }, h('label', { for: 'topic-series' }, 'Section'), series), h('p', { class: 'hint' }, 'Your topics are written before the others.'), h('footer', {}, button('Cancel', () => close()), h('button', { type: 'submit', class: 'btn main' }, 'Add topic'))));
        if (got) ask({ do: 'topic-add', ...got });
      };
      const item = t => h('li', { class: 'lesson' }, h('div', {}, h('h3', {}, t.title), (t.first || search.topics) && h('p', {}, tag(t.series), t.first && search.topics && h('span', { class: 'flag go' }, 'Goes first'))),
        h('div', { class: 'acts' }, !t.first && button('Do next', () => ask({ do: 'topic-first', title: t.title }), { disabled: sending }), !sending && menu(`More for ${t.title}`, [['Remove this topic', async () => { if (await confirm('Remove this topic?', `No lesson will be written about “${t.title}”.`, 'Remove', 'danger')) ask({ do: 'topic-remove', title: t.title }); }, 'danger']])));
      const results = h('div', { class: 'results' }), mine = waiting.filter(t => t.first && !t.roadmap), steps = waiting.filter(t => t.first && t.roadmap), rest = waiting.filter(t => !t.first);
      const folds = (title, groups) => groups.length > 0 && h('section', {}, h('h2', {}, title), h('div', { class: 'folds' }, groups.map(([k, n, list, theme]) => {
        const body = h('div', { class: 'results' }), fill = () => { if (!body.firstChild) body.append(...longList(`topics ${k}`, list, item, { class: 'lesson-list' })); };
        if (unfolded.has(k)) fill();
        return h('details', { open: unfolded.has(k), ontoggle: e => { if (e.target.open) { unfolded.add(k); fill(); } else unfolded.delete(k); } }, h('summary', {}, h('span', { class: `swatch ${theme}` }), h('strong', {}, n), h('span', {}, list.length)), body);
      })));
      const show = () => { const q = search.topics.toLowerCase();
        if (q) { const list = waiting.filter(t => `${t.title} ${SECTIONS[t.series]}`.toLowerCase().includes(q)); return results.replaceChildren(...(list.length ? longList(`find ${q}`, list, item, { class: 'lesson-list' }) : [h('div', { class: 'empty' }, h('p', {}, `Nothing matches "${search.topics}".`))])); }
        results.replaceChildren(...[h('section', {}, h('h2', {}, 'Up next'), h('p', { class: 'hint' }, mine.length ? 'The ones you chose go first. After them come roadmap steps, with one everyday topic after every 4.' : 'You have not chosen any. Roadmap steps come next, with one everyday topic after every 4. Choose "Do next" on an everyday topic to put it here.'), mine.length > 0 && longList('topics mine', mine, item, { class: 'lesson-list' })),
          folds('Roadmap steps', [...new Set(steps.map(t => t.roadmap.slug))].map(k => [`map-${k}`, steps.find(t => t.roadmap.slug === k).roadmap.name, steps.filter(t => t.roadmap.slug === k), 'blue'])),
          folds('Everyday topics', sections(rest).map(([k, n]) => [k, n, rest.filter(t => t.series === k), THEME[k] ?? 'red']))].filter(Boolean));
      };
      show();
      return [h('header', { class: 'head' }, h('div', {}, h('h1', {}, 'Topics'), h('p', {}, `${many(waiting.length, 'topic')} waiting to become lessons.`)), h('div', { class: 'tools' }, find('topics', 'Search topics', show), button('Add topic', add, { kind: 'main', icon: 'plus', disabled: sending }))), note, h('div', { class: 'list-page' }, results)];
    },
  };
}
