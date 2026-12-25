// Small pictures drawn dot by dot, so that what is pressed looks made of the same stuff as the world.
const INK = { o:'#17122b', w:'#fff6e0', c:'#b9b0d8', r:'#ef5d70', R:'#a8324a', y:'#ffcf5c', b:'#7ea2f5', g:'#7fcf8c', s:'#f3c49c', n:'#9a5f3a', p:'#c39bff' };
export const PICTURES = {
  gomoku:['sssnssnssss', 'sooossnssss', 'nooonnnnnnn', 'sooosswwwss', 'sssnsswwwss', 'nnnnnnwwwnn', 'sssnssnssss', 'sssnsooosss', 'nnnnnooonnn', 'sssnsooosss', 'sssnssnssss'],
  reversi:['ggggggggggg', 'ggoogggwwgg', 'goooogwwwwg', 'goooogwwwwg', 'ggoogggwwgg', 'ggggggggggg', 'ggwwgggoogg', 'gwwwwgoooog', 'gwwwwgoooog', 'ggwwgggoogg', 'ggggggggggg'],
  chess:['....oo.....', '...owwoo...', '..owwwwwo..', '.owowwwwwo.', 'owwwwwwwwo.', 'owwoowwwwo.', '.oo.owwwwo.', '...owwwwo..', '..owwwwwwo.', '.oyyyyyyyyo', '.oooooooooo'],
  // How somebody feels.
  'mood-happy':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyyoyyyoyyy', 'yyyoyyyoyyy', 'yyyyyyyyyyy', '.yoyyyyyoy.', '..yoooooy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-calm':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyyyyyyyyyy', 'yyoooyoooyy', 'yyyyyyyyyyy', '.yyoyyyoyy.', '..yyoooyy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-fired':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yoyyyyyyyoy', 'yyooyyyooyy', 'yyyoyyyoyyy', '.yyoooooyy.', '..yowwwoy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-tired':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyyyyyyyyyy', 'yyoooyoooyy', 'ybyyyyyyyyy', '.byyoooyyy.', '..yoyyyoy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-stuck':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyoyoyoyoyy', 'yyyoyyyoyyy', 'yyoyoyoyoyy', '.yyyyyyyyy.', '..yoyoyoy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-sad':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyoyyyyyoyy', 'yyyoyyyoyyy', 'yyybyyyyyyy', '.yybooooyy.', '..yoyyyoy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-sleepy':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yyyyyyyyyyy', 'yyoooyoooyy', 'yyyyyyyyyyy', '.yyyoooyyy.', '..yyoooyy..', '..yyyyyyy..', '...yyyyy...'],
  'mood-proud':['...yyyyy...', '..yyyyyyy..', '.yyyyyyyyy.', 'yoooooooooy', 'yyoooyoooyy', 'yyyyyyyyyyy', '.yyoyyyoyy.', '..yyoooyy..', '..yyyyyyy..', '...yyyyy...'],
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
  contents:['ooooooooooo', 'owwwwwwwwwo', 'owrwccccwwo', 'owwwwwwwwwo', 'owrwcccccwo', 'owwwwwwwwwo', 'owrwcccwwwo', 'owwwwwwwwwo', 'ooooooooooo'],
  door:['.nnnnnnn...', '.nyyyyyn...', '.nyyyyyn.r.', '.nyyyyyn.rr', '.nyyrrrrrrr', '.nyyyyyn.rr', '.nyyyyyn.r.', '.nyyyyyn...', '.nyyyyyn...', 'nnnnnnnnn..'],
  again:['...yyyy..y.', '..yy..yyyy.', '.yy.....yy.', '.yy...yyyy.', '.yy........', '.yy.....yy.', '.yy.....yy.', '..yy...yy..', '...yyyyy...'],
  next:['.yy.....yy.', '.yyyy...yy.', '.yyyyyy.yy.', '.yyyyyyyyy.', '.yyyyyyyyy.', '.yyyyyyyyy.', '.yyyyyy.yy.', '.yyyy...yy.', '.yy.....yy.'],
  pause:['...........', '.yyy...yyy.', '.yyy...yyy.', '.yyy...yyy.', '.yyy...yyy.', '.yyy...yyy.', '.yyy...yyy.', '.yyy...yyy.', '...........'],
  play:['..yy.......', '..yyyy.....', '..yyyyyy...', '..yyyyyyyy.', '..yyyyyyyyy', '..yyyyyyyy.', '..yyyyyy...', '..yyyy.....', '..yy.......'],
  lamp:['...yyyyy...', '..yywwwyy..', '.yywwwwwyy.', '.yyyyyyyyy.', '.....n.....', '.....n.....', '.....n.....', '.....n.....', '...nnnnn...'],
  hut:['.....r.....', '....rrr.oo.', '...rrrrroo.', '..rrrrrrro.', '.rrrrrrrrr.', 'rrrrrrrrrrr', '.nnnnnnnnn.', '.nyynnnoon.', '.nyynnnoon.', '.nnnnnnoon.'],
  hear:['.....y...y.', '...yyy.y..y', '.yyyyy..y.y', '.yyyyy..y.y', '.yyyyy..y.y', '...yyy.y..y', '.....y...y.'],
  more:['...........', '...........', '...........', '.yy.yy.yy..', '.yy.yy.yy..', '...........', '...........', '...........'],
};
// Things for sale. The letters f and d take the colours of the thing.
const FACE = ['.fffffffff.', 'fffffffffff', 'ffeefffeeff', 'ffeefffeeff', 'fffwwkwwfff', '.ffwwwwwff.', '..fffffff..'];
const face = (ears, colors) => [[...ears, ...FACE], { k:'#f0a0a8', e:'#1d1828', ...colors }];
const SHIRT = ['..ff...ff..', '.fffffffff.', 'fffffffffff', 'ff.fffff.ff', '...fffff...', '...fffff...', '...fffff...'];
const shirt = (dots, colors) => [SHIRT.map((row, y) => [...row].map((dot, x) => dot === '.' ? dot : dots(x, y)).join('')), colors];
const CHAIR = ['..fffffff..', '..fdddddf..', '..fdddddf..', 'ff.ddddd.ff', 'fffdddddfff', 'fffffffffff', 'fffffffffff', '.o.......o.'], RUG = ['.fffffffff.', 'fdddddddddf', 'fdkdkdkdkdf', 'fdddddddddf', 'fdkdkdkdkdf', 'fdddddddddf', '.fffffffff.'];
const WALL = ['fffffffffff', 'fdfffdfffdf', 'fffffffffff', 'fffdfffdfff', 'fffffffffff', 'fdfffdfffdf', 'fffffffffff', 'nnnnnnnnnnn'];
export const GOODS = {
  coin:[['..yyyyy..', '.ywwyyyY.', 'ywwyYyyYY', 'ywyyYyyYY', 'ywyyYyyYY', 'yyyyYyyYY', 'yyyyYyyYY', '.yyyyyYY.', '..YYYYY..'], { Y:'#c98a2c' }],
  cat:face(['.f.......f.', '.ff.....ff.', '.fff...fff.'], { f:'#57506f', w:'#f1e8d8', e:'#d8f06a' }), shiba:face(['...........', '.dd.....dd.', '.ddf...fdd.'], { f:'#d9924e', d:'#a8642f', w:'#fff1dc' }),
  rabbit:face(['..ff...ff..', '..fk...kf..', '..fk...kf..'], { f:'#e9e2ee', w:'#ffffff', e:'#a8324a' }), fox:face(['.d.......d.', '.fd.....df.', '.fff...fff.'], { f:'#e0703a', d:'#3a2a35', w:'#fff1dc', k:'#1d1828' }),
  penguin:face(['...........', '...........', '...fffff...'], { f:'#3c4560', w:'#f6f2ea', k:'#f0a03c', e:'#ffffff' }), owl:face(['.d.......d.', '.dd.....dd.', '.ddfffffdd.'], { f:'#9a7350', d:'#6f5038', w:'#f0dcb4', k:'#f0a03c', e:'#ffcf5c' }),
  stripes:shirt((x, y) => y % 2 ? 'w' : 'b', {}), overalls:shirt((x, y) => y > 2 || (y > 0 && (x === 3 || x === 7)) ? 'f' : 'w', { f:'#4a6fa8' }), knit:shirt((x, y) => y === 3 ? 'w' : y === 5 ? 'g' : 'f', { f:'#b5423f' }), robe:shirt((x, y) => (x * 3 + y * 5) % 11 === 0 ? 'y' : 'f', { f:'#4a3d8a' }),
  goldcrown:[['y....y....y', 'yy..yyy..yy', 'yyyyyyyyyyy', 'yryybbbyyry', 'YYYYYYYYYYY'], { Y:'#c98a2c' }], tophat:[['..fffffff..', '..fffffff..', '..fffffff..', '..rrrrrrr..', '..fffffff..', 'fffffffffff'], { f:'#4a4566' }],
  ears:[['f.........f', 'ff.......ff', 'fkf.....fkf', 'fkkf...fkkf', 'fffffffffff'], { f:'#57506f', k:'#f0a0a8' }], halo:[['...yyyyy...', '.yy.....yy.', 'y.........y', '.yy.....yy.', '...yyyyy...'], {}],
  chairs:[CHAIR, { f:'#7b3f4d', d:'#96505a' }], 'chairs-forest':[CHAIR, { f:'#3f7a5c', d:'#5a9a72' }], 'chairs-navy':[CHAIR, { f:'#3f5490', d:'#5f78b8' }], 'chairs-honey':[CHAIR, { f:'#b9792f', d:'#dba04a' }],
  rug:[RUG, { f:'#d2b184', d:'#86404b', k:'#c48a5c' }], 'rug-ocean':[RUG, { f:'#cfe3e6', d:'#35608c', k:'#5f9fb8' }], 'rug-moss':[RUG, { f:'#e0dcb0', d:'#527a48', k:'#9ab06a' }], 'rug-stars':[RUG, { f:'#f0d9a4', d:'#3a3470', k:'#ffe08a' }],
  wall:[WALL, { f:'#3f6470', d:'#55838f' }], 'wall-rose':[WALL, { f:'#a9626e', d:'#c98a94' }], 'wall-sage':[WALL, { f:'#6f8c5e', d:'#93ad7c' }], 'wall-dusk':[WALL, { f:'#5b4a8f', d:'#8f7cc0' }],
  // What can stand in a place of the room for nothing, from an empty place on.
  'piece-0':[['c.c.c.c.c.c', '...........', 'c.........c', '...........', 'c.........c', '...........', 'c.c.c.c.c.c'], {}],
  'piece-1':[['...ggggg...', '..ggGgggg..', '.gggggGggg.', '..gGggggg..', '...ggggg...', '.....n.....', '..fffffff..', '...fffff...', '...fffff...'], { G:'#4f9a5f', f:'#cf7d58' }],
  'piece-2':[['..r...y....', '.ryr.yry.p.', '..r...y.pyp', '...g..g..p.', '....g.g.g..', '...bbbbbb..', '....bbbb...', '....bbbb...', '...bbbbbb..'], {}],
  'piece-3':[['..rrrrrr...', '...bbbbbbb.', '...wwwwwww.', '.yyyyyyyy..', '.wwwwwwww..', '..gggggggg.', '..wwwwwwww.', '.pppppppp..'], {}],
  'piece-4':[['...ggggg...', '..ggggggg..', '...ggggg...', '.pppppp....', 'pppppppyyy.', 'ppppppyyyyy', '.ppppp.yyy.'], {}],
  'piece-5':[['...ww......', '..wwwww.rr.', '..wwwwwwrr.', '..wwww..rr.', '.nnnnnnnnn.', '..n.....n..', '..n.....n..', '..n.....n..'], {}],
  petbed:[['...........', '..fffffff..', '.fwwwwwwwf.', 'ffwwrrrwwff', 'fffwwwwwfff', '.fffffffff.', '..fffffff..'], { f:'#c98f5c' }],
  clock:[['...nnnnn...', '..nwwowwn..', '..nwwoown..', '..nwwwwwn..', '...nnnnn...', '...noyon...', '...noyon...', '...nyyyn...', '..nnnnnnn..'], {}],
  telescope:[['........bb.', '......bbbbb', '....ybbbbb.', '..bbbyb....', '.bbbb......', '..b.nnn....', '....n.n....', '...n...n...', '..n.....n..'], {}],
  'corner-globe':[['...bbbbb...', '..bggbbgb..', '.bgggbbbbb.', '.bggbbbggb.', '.bbbbbgggb.', '..bbbbggb..', '...bbbbb...', '.....n.....', '...nnnnn...'], {}],
  'corner-tank':[['ccccccccccc', 'cbbbbbbbbbc', 'cbbrrbbbbbc', 'cbrrrrbrbbc', 'cbbrrbbbgbc', 'cbbbbbbggbc', 'ccccccccccc', 'nnnnnnnnnnn', 'nnnnnnnnnnn'], {}],
  'corner-gramophone':[['......yyyy.', '....yyyyyyy', '...yyy.yyyy', '...yy...yy.', '....yy.....', '.ooooyoooo.', '.nnnnnnnnn.', '.nnnnnnnnn.', '.n.......n.'], {}],
};
export function picture(name) {
  const [rows, own] = Object.hasOwn(PICTURES, name) ? [PICTURES[name], {}] : Object.hasOwn(GOODS, name) ? GOODS[name] : []; if (!rows) return '';
  const dots = rows.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map(run => `<rect x="${run.index}" y="${y}" width="${run[0].length}" height="1" fill="${own[run[1]] || INK[run[1]]}"/>`));
  return `<svg class="pixels" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${dots.join('')}</svg>`;
}
export const inks = Object.keys(INK);
