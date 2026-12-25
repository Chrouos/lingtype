// A round of reading for one reader, on this page alone: the same steps, in the same shape, as rounds.py tells them to a table.
// Here nobody is waited for, so a step is over when the reader has done it. Below it, what both ways of playing share.
import { judge } from './recall.mjs';
import { wholeWordOffset } from './notebook.mjs';

export const KINDS = ['desk', 'find', 'mend', 'order'], QUESTIONS = ['word', 'happened', 'next'], WRITTEN = 120;
const FIRST = { desk:'read', find:'choose', mend:'mend', order:'order' }, AFTER = { read:'pick', mean:'shown', shown:'ask', ask:'told', choose:'talk', mend:'whole' };
// What a round is worth at most. Only finding and ordering count tries, and nobody is compared by it.
export const mostPoints = (kind, items) => kind === 'desk' ? 0 : kind === 'mend' ? items.reduce((sum, item) => sum + item.gaps.length, 0) : items.length * 2;

function shuffled(random) {
  for (;;) { const order = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // Not in order yet, and not one step from it either.
    if (!['0123', '1023', '0213', '0132'].includes(order.join(''))) return order; }
}

export function createAlone({ kind, passages, items = passages.map((_, p) => ({ p })), me, random = Math.random, id = `alone-${Math.floor(Math.random() * 1e9).toString(36)}` }) {
  let at = -1, step = 0, version = 0, phase = '', points = 0, play = {};
  const item = () => items[at], sentences = () => passages[item().p].sentences;
  function enter(next) { phase = next; step++; version++; }
  function begin() {
    if (++at >= items.length) return enter('done');
    if (kind === 'desk') play = { reached:0, pick:null, chosen:null, note:null, answer:null, question:QUESTIONS[at % QUESTIONS.length] };
    if (kind === 'find') play = { tries:[], meaning:null, answer:item().pool.indexOf(item().target) };
    if (kind === 'mend') play = { gaps:item().gaps.slice(0, 5).sort((a, b) => a.i - b.i).map(({ i, word }) => ({ i, word, start:wholeWordOffset(sentences()[i].text, word), state:'open', hint:false, heard:false, wrong:0, last:'' })) };
    if (kind === 'order') { const queue = shuffled(random); play = { queue, tries:0, right:false, fine:false }; }
    enter(FIRST[kind]);
  }
  function next() {
    if (kind === 'desk' && phase === 'pick') { play.chosen = play.pick >= 0 ? play.pick : null; return enter(play.chosen === null ? 'ask' : 'mean'); }
    if (kind === 'find' && phase === 'choose' && play.tries.includes(play.answer)) points += 3 - play.tries.length;
    if (kind === 'mend' && phase === 'mend') { for (const gap of play.gaps) if (gap.state === 'open') gap.state = 'given'; points += play.gaps.filter(gap => gap.state === 'right').length; }
    if (kind === 'order' && phase === 'order') { play.tries++; play.right = play.queue.every((card, i) => card === i); if (play.right) points += 3 - play.tries; return enter(!play.right && play.tries < 2 ? 'order' : 'seen'); }
    if (phase in AFTER) enter(AFTER[phase]); else begin();
  }
  const open = i => phase === 'mend' && play.gaps[i]?.state === 'open' ? play.gaps[i] : null, rest = () => { if (!play.gaps.some(gap => gap.state === 'open')) next(); };
  const deeds = {
    next() { if (phase === 'read') play.reached = sentences().length; if (phase === 'pick') play.pick = -1; if (phase !== 'mend') next(); },
    at(value) { if (phase !== 'read' || value <= play.reached) return; play.reached = Math.min(value, sentences().length); if (play.reached === sentences().length) next(); },
    pick(value) { if (phase === 'pick') { play.pick = value; next(); } },
    write(value) { const text = [...value.replace(/\s+/g, ' ').trim()].slice(0, WRITTEN).join(''); if (!text || !['mean', 'ask'].includes(phase) || phase === 'ask' && play.question === 'word') return; play[phase === 'mean' ? 'note' : 'answer'] = text; next(); },
    word(value) { if (phase === 'ask' && play.question === 'word' && sentences().some(one => wholeWordOffset(one.text, value) >= 0)) { play.answer = value.toLowerCase(); next(); } },
    bring(value) { play.meaning = value[play.answer] || ''; },
    choose(value) { if (phase !== 'choose' || play.tries.includes(value)) return; play.tries.push(value); if (value === play.answer || play.tries.length > 1) next(); },
    hear(i) { const gap = open(i); if (gap) gap.heard = true; }, hint(i) { const gap = open(i); if (gap) gap.hint = true; }, give(i) { const gap = open(i); if (gap) { gap.state = 'given'; rest(); } },
    fill([i, text]) { const gap = open(i); if (!gap || !text.trim()) return; gap.last = judge(text, gap.word.toLowerCase().replace(/’/g, "'")); if (gap.last === 'right') gap.state = 'right'; else if (gap.last === 'wrong' && ++gap.wrong > 2) gap.state = 'given'; rest(); },
    move([card, to]) { const from = play.queue.indexOf(card); if (phase !== 'order' || from < 0 || from === to) return; play.queue.splice(from, 1); play.queue.splice(to, 0, card); }, fine() { if (phase === 'seen' && !play.right) play.fine = !play.fine; },
  };
  function told() {
    if (phase === 'done') return {}; const all = sentences();
    if (kind === 'desk') {
      const { question, pick, note, answer, chosen } = play, mine = { ...me(), mine:true };
      return { sentences:all, question, mine:{ pick, note, answer }, chosen, votes:chosen === null ? 0 : 1, ...(phase === 'shown' ? { notes:note ? [{ ...mine, text:note, helpful:0, helped:false }] : [] } : {}), ...(phase === 'told' ? { answers:answer ? [{ ...mine, text:answer }] : [] } : {}) };
    }
    if (kind === 'find') return { pool:item().pool.map(i => all[i]), meaning:play.meaning, tries:[...play.tries], right:play.tries.includes(play.answer), ...(phase === 'talk' ? { answer:play.answer, firsts:item().pool.map((_, i) => play.tries[0] === i ? 1 : 0) } : {}) };
    if (kind === 'mend') return { sentences:all.map((one, i) => { const gap = play.gaps.find(gap => gap.i === i), parts = gap ? [one.text.slice(0, gap.start), one.text.slice(gap.start + gap.word.length)] : [one.text]; return gap?.state === 'open' ? { parts } : { ...one, parts }; }),
      gaps:play.gaps.map(({ i, state, hint, word, last, wrong, heard }) => ({ i, state, mine:true, who:me().id, name:me().name, hint:hint ? word[0] : '', ...(state === 'open' ? { last, wrong, ...(heard ? { say:all[i].text } : {}) } : { word }) })) };
    const four = all.slice(item().first, item().first + 4), over = phase === 'seen';
    return { queue:play.queue.map(card => ({ card, text:four[card].text, mine:true, who:me().id, name:me().name, link:(over || play.tries) && card ? item().links[card - 1] : null })), tries:play.tries, ...(over ? { right:play.right, fine:play.fine ? 1 : 0, agreed:play.fine, answer:[0, 1, 2, 3], sentences:four } : {}) };
  }
  begin();
  return {
    alone:true, id,
    act(at, deed, value) { if (at !== step || phase === 'done') return; deeds[deed]?.(value); version++; },
    state() {
      const one = passages[(items[Math.min(at, items.length - 1)] || { p:0 }).p];
      return { id, version, step, kind, phase, n:at + 1, total:items.length, me:0, late:false, left:null, most:false, ready:false, players:[{ ...me(), done:false, at:kind === 'desk' && phase === 'read' ? play.reached : null }], waiting:[], title:one.title, bookId:one.bookId, section:one.section, points, ...told() };
    },
  };
}
