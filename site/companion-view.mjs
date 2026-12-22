// Momo, an ink cat who types along, drawn in SVG, moved by CSS from a few data attributes.
const wearing = {
  scarf:'<g data-present="scarf"><path d="M34 101c22 13 110 13 132 0l3 13c-26 14-112 14-138 0z" fill="#d9534f"/><path d="M132 114l17-4 5 26-16 3z" fill="#c24440"/><path d="M58 109l3 12M84 112l1 12M112 112l-1 12" stroke="#f3b6a7" stroke-width="3"/></g>',
  glasses:'<g data-present="glasses" fill="rgba(255,255,255,.16)" stroke="#c9963c" stroke-width="3.4"><circle cx="75" cy="74" r="15"/><circle cx="125" cy="74" r="15"/><path d="M90 73q10-6 20 0M60 71l-16-4M140 71l16-4" fill="none"/></g>',
  bow:'<g data-present="bow" transform="translate(141 34) rotate(18)"><path d="M0 0l-19-11q-5 11 0 22zM0 0l19-11q5 11 0 22z" fill="#e8759a"/><circle r="5.5" fill="#c95580"/></g>',
  nightcap:'<g data-present="nightcap"><path d="M61 41C70 12 112 2 150 24c10 6 15 17 13 30-6-10-15-16-24-16z" fill="#5d7fc4"/><path d="M56 40q43-17 87-1l-2 11q-42-15-83 1z" fill="#eef2fb"/><circle cx="163" cy="57" r="7.5" fill="#eef2fb"/><path d="M100 17l2 4 4 .6-3 3 .8 4.4-3.800-2-3.800 2 .8-4.400-3-3 4-.6z" fill="#ffe08a"/></g>',
  flower:'<g data-present="flower" transform="translate(56 38)"><g fill="#fff3f6" stroke="#f0b7c6" stroke-width="1"><circle cy="-9" r="6.500"/><circle cx="8.600" cy="-2.800" r="6.500"/><circle cx="5.300" cy="7.300" r="6.500"/><circle cx="-5.300" cy="7.300" r="6.500"/><circle cx="-8.600" cy="-2.800" r="6.500"/></g><circle r="5" fill="#f6b93b"/></g>',
  crown:'<g data-present="crown"><path d="M73 36l-5-27 17 12 15-18 15 18 17-12-5 27q-27-9-54 0z" fill="#f2c14e" stroke="#cf9a2b" stroke-width="2" stroke-linejoin="round"/><circle cx="100" cy="24" r="3.600" fill="#d9534f"/><circle cx="82" cy="27" r="2.600" fill="#5d7fc4"/><circle cx="118" cy="27" r="2.600" fill="#5d7fc4"/></g>',
};
export function catMarkup(worn = '') {
  return `<svg class="cat" viewBox="0 0 200 160" aria-hidden="true" focusable="false">
<path class="cat-tail" d="M163 128c26 2 32-20 20-32-6-6-15-2-12 6" fill="none" stroke-width="11" stroke-linecap="round"/>
<g class="cat-body"><path class="cat-fur" d="M28 142C22 96 34 62 54 47L52 17q0-6 6-3l25 19q17-4 34 0l25-19q6-3 6 3l-2 30c20 15 32 49 26 95z"/>
<path class="cat-ear" d="M59 25l15 12q-8 3-14 8zM141 25l-15 12q8 3 14 8z"/>
<g class="cat-eyes"><ellipse cx="75" cy="75" rx="7" ry="9"/><ellipse cx="125" cy="75" rx="7" ry="9"/></g><g class="cat-shine"><circle cx="78" cy="71" r="2.600"/><circle cx="128" cy="71" r="2.600"/></g>
<path class="cat-closed" d="M66 76q9 7 18 0M116 76q9 7 18 0"/><path class="cat-joy" d="M66 79q9-12 18 0M116 79q9-12 18 0"/>
<g class="cat-cheeks"><ellipse cx="60" cy="90" rx="8" ry="4.500"/><ellipse cx="140" cy="90" rx="8" ry="4.500"/></g>
<path class="cat-mouth" d="M97 85h6l-3 3zM100 88q-1 7-9 5M100 88q1 7 9 5"/><path class="cat-gasp" d="M100 87q5 0 5 5.500t-5 5.500-5-5.500 5-5.500z"/>
<path class="cat-whiskers" d="M48 82l-20-4M48 89l-20 3M152 82l20-4M152 89l20 3"/>${wearing[worn] || ''}</g>
<g class="cat-keyboard"><path d="M40 132h120l10 24H30z"/><path class="cat-keys" d="M48 138h13M66 138h13M84 138h13M102 138h13M120 138h13M138 138h13M45 146h14M64 146h72M141 146h14"/></g>
<ellipse class="cat-paw left" cx="70" cy="131" rx="14" ry="10"/><ellipse class="cat-paw right" cx="130" cy="131" rx="14" ry="10"/></svg>`;
}

const furs = ['#e8a35c', '#8f9bb3', '#c98d6b', '#6f7f6a', '#b48ac0', '#d9b56c', '#7aa5b8', '#c97f88'];
// A small cat face for a reader, always the same colour for the same name.
export function catFace(name) {
  let hash = 0;
  for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return `<svg class="cat-face" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M4 28C2 17 5 11 7 9V3q0-2 2-1l5 4h4l5-4q2-1 2 1v6c2 2 5 8 3 19z" fill="${furs[hash % furs.length]}"/><g fill="#1d1f24"><ellipse cx="11.500" cy="16" rx="1.700" ry="2.300"/><ellipse cx="20.500" cy="16" rx="1.700" ry="2.300"/></g><path d="M16 19.500q-.5 2.500-3 2M16 19.500q.5 2.500 3 2" fill="none" stroke="#1d1f24" stroke-width="1.200" stroke-linecap="round"/></svg>`;
}

// What the cat is doing, how long it lasts and what follows. No duration: until something happens.
const poses = {
  idle:{ next:'sleep', after:25000 }, typing:{ next:'idle', after:1300 }, oops:{ next:'idle', after:900 },
  happy:{ next:'idle', after:2600 }, sleep:{},
};
export function createCat(element) {
  if (!element?.querySelector) return { stroke() {}, pose() {}, say() {}, dress() {} };
  const cat = element.querySelector('.companion-cat'), bubble = element.querySelector('.companion-bubble');
  let timer, bubbleTimer, paw = 'left', worn = null;
  function pose(name) {
    clearTimeout(timer); element.dataset.pose = name;
    const { next, after } = poses[name];
    if (next) timer = setTimeout(() => pose(next), after);
  }
  return {
    pose,
    stroke(kind) {
      if (kind === 'none') return;
      if (kind === 'error') { pose('oops'); return; }
      // Joy outlasts the keys that follow it.
      if (element.dataset.pose !== 'happy') pose('typing');
      paw = paw === 'left' ? 'right' : 'left';
      element.dataset.paw = kind === 'space' ? 'both' : paw;
      clearTimeout(element.lift); element.lift = setTimeout(() => { element.dataset.paw = ''; }, 90);
    },
    say(text, time = 2600) {
      clearTimeout(bubbleTimer); bubble.textContent = text; bubble.hidden = !text;
      if (text) bubbleTimer = setTimeout(() => { bubble.hidden = true; }, time);
    },
    dress(present) { if (present !== worn) { worn = present; cat.innerHTML = catMarkup(present); } },
  };
}
