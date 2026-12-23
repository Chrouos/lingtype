// Small pictures drawn dot by dot, so that what is pressed looks made of the same stuff as the world.
const INK = { o:'#17122b', w:'#fff6e0', c:'#b9b0d8', r:'#ef5d70', R:'#a8324a', y:'#ffcf5c', b:'#7ea2f5', g:'#7fcf8c', s:'#f3c49c', n:'#9a5f3a', p:'#c39bff' };
export const PICTURES = {
  book:['...........', '.oooo.oooo.', 'owwwwowwwwo', 'owccwowccwo', 'owwwwowwwwo', 'owccwowccwo', 'owwwwowwwwo', 'orrrrorrrro', '.ooooooooo.'],
  tea:['...w..w....', '....w..w...', '...w..w....', '.ooooooo...', '.ogggggooo.', '.owwwwwo.o.', '.owwwwwo.o.', '.owwwwwoo..', '..owwwo....', 'ooooooooo..'],
  think:['..ooooooo..', '.owwwwwwwo.', 'owwwwwwwwwo', 'owwowowowwo', 'owwwwwwwwwo', '.owwwwwwwo.', '..ooooooo..', '...owo.....', '...ooo.....', '.oo........'],
  write:['.......oo..', '......orro.', '.....ocrrro', '....oyycro.', '...oyyyyo..', '..oyyyyo...', '.osyyyo....', '.ossyo.....', '.ooso......', '.oo........'],
  music:['...ooooo...', '..obbbbbo..', '.obooooobo.', '.obo...obo.', 'oooo...oooo', 'orro...orro', 'orro...orro', 'orro...orro', '.oo.....oo.'],
  stretch:['s...nnn...s', 's..nsssn..s', 'bb.sosos.bb', '.bb.sss.bb.', '..bbbbbbb..', '...bbbbb...', '...bbbbb...', '...cc.cc...', '...cc.cc...'],
  wave:['...oooooo..', '..osososso.', '..osososso.', '..osososso.', 'ooosssssso.', 'ossossssso.', '.ossssssso.', '..ossssso..', '...ooooo...'],
  heart:['..oo...oo..', '.orro.orro.', 'orwrrorrrro', 'orwrrrrrrro', 'orrrrrrrrRo', '.orrrrrrRo.', '..orrrrRo..', '...orrRo...', '....oRo....', '.....o.....'],
  laugh:['...ooooo...', '.ooyyyyyoo.', '.oyyyyyyyo.', 'oyyoyyyoyyo', 'oyoyoyoyoyo', 'oyyyyyyyyyo', 'oyowwwwwoyo', '.oyorrroyo.', '.ooyoooyoo.', '...ooooo...'],
  cheer:['.....o.....', '....oyo....', '....oyo....', 'ooooywyoooo', 'oyyywyyyyyo', '.oyyyyyyyo.', '..oyyyyyo..', '.oyyyoyyyo.', '.oyoo.ooyo.', '.oo.....oo.'],
  dance:['...oooooooo', '...oppppppo', '...oppppppo', '...opoooopo', '...opo..opo', '...opo..opo', '.ooopoooopo', 'oppppoppppo', 'opppoopppo.', '.ooo..ooo..'],
  sleep:['bbbbbb.....', '....bb.....', '...bb......', '..bb...bbbb', '.bb......bb', 'bbbbbb..bb.', '.......bbbb', '..bbb......', '...b.......', '..bbb......'],
};
export function picture(name) {
  const rows = Object.hasOwn(PICTURES, name) ? PICTURES[name] : null; if (!rows) return '';
  const dots = rows.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map(run => `<rect x="${run.index}" y="${y}" width="${run[0].length}" height="1" fill="${INK[run[1]]}"/>`));
  return `<svg class="pixels" viewBox="0 0 11 ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${dots.join('')}</svg>`;
}
export const inks = Object.keys(INK);
