// How much of the owner's Claude plan is used, the brake, and video making on or off
import { h, button } from './ui.js';

const LIMITS = [['five_hour', '5-hour limit'], ['seven_day', 'Weekly limit']];
const when = t => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const usedNow = (w, now = Date.now()) => (!w ? null : Date.parse(w.resets) <= now ? 0 : w.used);

/** usage: usage.json; machine: settings.machine; ask(command); check() reads the numbers again; checking: a check is on its way */
export function usageCard({ usage, machine, ask, check, checking, ago }) {
  const brake = { five_hour: 70, seven_day: 80, ...machine?.brake }, on = machine?.on !== false;
  const stopped = LIMITS.find(([k]) => { const u = usedNow(usage?.[k]); return u !== null && brake[k] > 0 && brake[k] < 100 && u >= brake[k]; });
  const bar = ([k, name]) => {
    const w = usage?.[k], used = usedNow(w), tone = used === null ? '' : used >= brake[k] ? 'stop' : used >= brake[k] - 15 ? 'near' : 'ok';
    return h('div', { class: 'limit' },
      h('p', { class: 'line' }, h('span', {}, name), h('b', {}, used === null ? 'Not known yet' : `${used}% used`)),
      h('div', { class: `limitbar ${tone}`, role: 'meter', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': used ?? 0 }, h('i', { style: `--used: ${(used ?? 0) / 100}` }), h('span', { class: 'mark', style: `--at: ${brake[k] / 100}`, title: `Brake at ${brake[k]}%` })),
      h('p', { class: 'hint' }, w ? (used === 0 && w.used > 0 ? `Started again at ${when(w.resets)}` : `Resets ${when(w.resets)}`) : '', ` · brake at ${brake[k]}%`));
  };
  const number = (k, label) => h('label', { class: 'field small' }, h('span', {}, label), h('input', { type: 'number', min: 10, max: 100, step: 1, value: brake[k], name: k, inputmode: 'numeric' }));
  const save = e => { e.preventDefault(); const f = new FormData(e.target), n = k => Math.round(+f.get(k)); ask({ do: 'brake', on, five_hour: n('five_hour'), seven_day: n('seven_day') }); };
  return h('section', { class: 'card usage' },
    h('div', { class: 'line' }, h('h2', {}, 'Claude plan'), h('label', { class: 'auto3d' }, h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: e => ask({ do: 'brake', on: e.target.checked, five_hour: brake.five_hour, seven_day: brake.seven_day }) }), 'Make videos')),
    !on ? h('p', { class: 'note warn' }, 'Video making is paused. Switch it on to go on.') : stopped ? h('p', { class: 'note warn' }, `Video making waits: the ${stopped[1].toLowerCase()} is above ${brake[stopped[0]]}%. It goes on by itself after the reset.`) : null,
    h('div', { class: 'limits' }, LIMITS.map(bar)),
    h('div', { class: 'line' }, h('p', { class: 'hint' }, checking ? 'Reading the numbers. This takes about a minute.' : usage ? `Read ${ago(usage.checked)}, from Claude's last work. Your own chats count too, but show up only at the next reading.` : 'No numbers yet. They appear after Claude\'s next work, or tap Check now.'),
      button('Check now', check, { disabled: checking })),
    h('details', {}, h('summary', {}, 'Change the brake'),
      h('form', { class: 'brake', onsubmit: save }, h('p', { class: 'hint' }, 'Video making waits while a limit is above its number, and goes on after the reset. 100 means no brake.'),
        number('five_hour', '5-hour, %'), number('seven_day', 'Weekly, %'), h('button', { class: 'btn', type: 'submit' }, 'Save'))));
}
