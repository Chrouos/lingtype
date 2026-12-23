// The guild board: what the reader has done, told the way a game tells it.
import { escapeHtml } from './data.mjs';

// Each level asks for more characters than the one before.
export const needed = level => Math.round(150 * (level - 1) ** 1.8 / 10) * 10;
export function levelOf(chars) { let level = 1; while (needed(level + 1) <= chars) level++; const from = needed(level), to = needed(level + 1); return { level, have:chars - from, need:to - from, rank:[35, 20, 10, 5, 1].findIndex(least => level >= least) }; }
const MARKS = { chars:[1000, 10000, 50000], streak:[3, 7, 30], words:[10, 50, 200] };
export const medals = have => Object.entries(MARKS).flatMap(([kind, marks]) => marks.map((mark, tier) => ({ kind, mark, tier, won:have[kind] >= mark })));
const next = (value, marks) => marks.find(mark => mark > value) ?? marks.at(-1);
const cells = (n, of, kind) => `<span class="cells ${kind}" aria-hidden="true">${Array.from({ length:of }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>`;

export function boardHtml({ t, number, name, chars, bestStreak, summary, goal, known, words, quests, signatures = '', history, day, minutes }) {
  const { level, have, need, rank } = levelOf(chars), { week, previousWeek, streak, days } = summary, wpm = week.wpm === null ? null : Math.round(week.wpm), before = previousWeek.wpm === null ? null : Math.round(previousWeek.wpm);
  const line = (key, values) => escapeHtml(t(key, values)), aim = next(known, [10, 25, 50, 100, 200, 400, 800]), pace = Math.max(60, Math.ceil((wpm || 0) / 20) * 20);
  const stat = (kind, label, value, bar, note) => `<li class="stat ${kind}"><span class="stat-name">${label}</span><strong>${value}</strong>${bar}<small>${note}</small></li>`;
  const step = Math.max(1, goal / 4), stacks = days.map((one, i) => { const n = one.ms ? Math.max(1, Math.min(8, Math.round(one.ms / 60000 / step))) : 0; return `<li class="${one.ms >= goal * 60000 ? 'met' : ''}${i === days.length - 1 ? ' today' : ''}" title="${escapeHtml(day(one))}"><span class="sr-only">${escapeHtml(day(one))}</span>${cells(n, 8, 'stack')}</li>`; }).join('');
  return `<section class="hero"><div class="level" aria-hidden="true"><small>LV</small><b>${level}</b></div><div class="hero-info"><h2><span class="sr-only">LV ${level} </span>${escapeHtml(name || t('world.me'))} <em>${line(`rank.${rank}`)}</em></h2><progress class="xp" max="${need}" value="${have}" aria-label="${line('board.xp')}"></progress><p>${line('board.toNext', { n:number(need - have) })}</p></div></section>
<h2 class="board-title">${line('board.today')}</h2><ul id="board-quests" class="board-quests">${quests}</ul><p id="board-message" class="message" role="status"></p>
<ul id="board-stats" class="board-stats">${stat('fire', line('stat.streak'), `${streak} <small>${line('activity.daysUnit')}</small>`, cells(Math.min(7, streak), 7, 'flames'), line(streak ? summary.active ? 'activity.started' : 'activity.keep' : 'stat.streakNone'))}
${stat('speed', line('stat.speed'), wpm === null ? '—' : `${wpm} <small>WPM</small>`, cells(Math.round((wpm || 0) / pace * 10), 10, 'gauge'), wpm === null || before === null ? line('activity.noPrev') : wpm > before ? `▲ ${wpm - before}` : wpm < before ? `▼ ${before - wpm}` : line('activity.same'))}
${stat('mind', line('board.known'), `${known} <small>/ ${aim}</small>`, cells(Math.floor(known / aim * 10), 10, 'gauge'), line('stat.words', { n:words }))}
${stat('time', line('activity.week'), week.ms > 0 && week.ms < 60000 ? `<small>${line('activity.little')}</small>` : `${minutes(week.ms)} <small>${line('activity.minutesUnit')}</small>`, cells(Math.min(10, Math.round(week.ms / 60000 / (goal * 7) * 10)), 10, 'gauge'), line('stat.weekGoal', { n:goal * 7 }))}</ul>
${signatures}
<h2 class="board-title">${line('board.days')}</h2><ol id="board-days" class="days">${stacks}</ol>
<h2 class="board-title">${line('board.medals')}</h2><ul class="medals">${medals({ chars, streak:bestStreak, words:known }).map(({ kind, mark, tier, won }) => `<li class="medal tier${tier}${won ? ' won' : ''}"><i class="${kind}" aria-hidden="true"></i><span>${line(`medal.${kind}`, { n:number(mark) })}</span><small>${line(won ? 'medal.won' : 'medal.not')}</small></li>`).join('')}</ul>
<h2 class="board-title">${line('board.log')}</h2><ol id="history-list" class="log">${history || `<li class="log-empty">${line('board.noLog')}</li>`}</ol>`;
}
