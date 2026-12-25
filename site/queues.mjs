// Four sentences in a row from the short books of the library, for 故事排隊. A machine can tell a tied sentence but not whether the
// four make sense in one order only, so these were read and chosen by hand. With each: the words that lean on what came before.
// One that is no longer in its book is passed over; test/rounds.test.mjs counts what is left.
import { readingSections } from './reading.mjs';
import { portions } from './picking.mjs';

const TALES = 'First Tales', FABLES = 'Short Fables of Aesop', LANDS = 'Tales from Many Lands';
// The easiest book comes first: whoever has read nothing yet plays from it.
export const QUEUES = [
  [TALES, 'Night came and the little tree went to sleep.', ['A fairy', 'When the little tree woke', 'It said']],
  [TALES, 'A goat came by.', ['He saw', 'ate all the leaves', 'Then']],
  [TALES, 'A duck made her nest under some leaves.', ['She', 'the eggs broke', 'came out']],
  [TALES, 'The mother duck was in the water.', ['Then', 'They all', 'too']],
  [TALES, 'An old woman lived there with her cat and her hen.', ['The old woman', 'I will have some eggs', 'The next day']],
  [TALES, 'Loki and the eagle went to the city.', ['The eagle stayed by the gate', 'He', 'She']],
  [TALES, 'When the giant came home, Idun was gone.', ['too', 'Then', 'heard the eagle']],
  [TALES, 'The next night the Frost Giant flew into the house while Thor was asleep.', ['He took the hammer', 'When Thor woke', 'It was gone']],
  [TALES, 'Loki took the falcon suit and put it on.', ['He flew', 'him flying', 'They']],
  [TALES, 'When he saw Loki, he said, "What do you want?"', ['Loki said', 'that hammer', 'It is buried']],
  [TALES, 'The bride ate a whole ox and eight salmon before the others had a bite.', ['very hungry', 'Yes', 'eaten anything']],
  [TALES, 'As soon as the hammer was in his lap, Thor tore off the veil.', ['the hammer', 'from it', 'The fire']],
  [LANDS, 'One very cold day in winter, a fox saw some men taking home a load of fish.', ['The fox', 'He', 'Then']],
  [LANDS, 'One day Dick earned a penny by blacking a man\'s shoes.', ['this penny', 'So', 'that cat']],
  [LANDS, 'The king and queen first gave the captain a great feast.', ['dishes filled with food', 'these dishes', 'white rats']],
  [FABLES, 'It happened that a Dog had got a piece of meat and was carrying it home in his mouth to eat it in peace.', ['on his way home', 'As he crossed', 'it was another dog']],
  [FABLES, 'Two Fellows were travelling together through a wood, when a Bear rushed out upon them.', ['One of the travellers', 'The other', 'coming up to him']],
  [FABLES, 'Patty the Milkmaid was going to market carrying her milk in a Pail on her head.', ['As she went along', 'some fowls', 'these eggs']],
  [FABLES, 'A Man had lost his way in a wood one bitter winter\'s night.', ['As he was roaming about', 'the Satyr\'s cell', 'What do you do that for']],
];
export const QUEUE_BOOKS = [...new Set(QUEUES.map(([title]) => title))];

// The queues of one book as it stands now: `passages` of just the four sentences, and what is asked about them.
export function queuesFrom(item, bookId, skip = new Set()) {
  const passages = [], items = [], all = readingSections(item).flatMap(({ value }) => { const found = portions(item, bookId, value, 0, Infinity, Infinity); return found.length ? [{ ...found[0], sentences:found.flatMap(one => one.sentences) }] : []; });
  for (const [title, begins, words] of QUEUES) {
    if (title !== item.title) continue; const section = all.find(({ sentences }) => sentences.some(one => one.text === begins)); if (!section) continue;
    const first = section.sentences.findIndex(one => one.text === begins), four = section.sentences.slice(first, first + 4), links = words.map((word, i) => { const at = four[i + 1]?.text.indexOf(word) ?? -1; return [at, at + word.length]; });
    if (four.length < 4 || links.some(([at]) => at < 0) || four.some((one, i) => one.number !== four[0].number + i) || skip.has(four[0].mark)) continue;
    items.push({ p:passages.length, first:0, links }); passages.push({ bookId, title:item.title, section:section.section, sentences:four });
  }
  return { passages, items };
}
