// The stall by the path. What is picked is tried on in the world at once; only what is bought stays.
import { escapeHtml } from './data.mjs';
import { picture } from './pixels.mjs';
import { ROOM, WARES } from './purse.mjs';
import { codeOf, put } from './decor.mjs';

const COUNTERS = { pets:['pet'], clothes:['top', 'hat'], furniture:[...ROOM, 'piece'] }, AT = { top:3, hat:5 };
const SPOTS = { pets:'cat', clothes:'me', furniture:'room' };

export function createShop({ get, t, number, purse, look, atmosphere, changed, failed = () => {} }) {
  let counter = 'pets', picked = null, message = '';
  const ware = () => WARES.find(one => one.id === picked), say = (key, values) => escapeHtml(t(key, values));
  const worn = (one, value = look.read()) => one.kind === 'pet' ? purse.pet === one.id : ROOM.includes(one.kind) ? purse.room[one.kind] === one.id : one.kind === 'piece' ? purse.room.place.includes(codeOf(one.id)) : value[AT[one.kind]] === one.digit;
  const wearing = one => { const parts = [...look.read()]; parts[AT[one.kind]] = one.digit; return parts.join(''); };
  // The world as it is, with the picked thing in it.
  function show() {
    const one = ware();
    atmosphere.keep({ pet:one?.kind === 'pet' ? one.id : purse.pet, room:{ ...purse.room, ...(one && ROOM.includes(one.kind) ? { [one.kind]:one.id } : one?.kind === 'piece' ? { place:put(purse.room.place, codeOf(one.id)) } : {}) } });
    changed();
  }
  function paint() {
    const box = get('shop'); if (!box) return;
    const one = ware(), owned = one && purse.owns(one.id), short = one ? one.price - purse.coins : 0;
    box.innerHTML = `<div class="shop-head"><h1>${say('shop.title')}</h1><p class="shop-coins">${picture('coin')}<b>${number(purse.coins)}</b></p></div>
<div class="shelf-filters" role="group" aria-label="${say('shop.title')}">${Object.keys(COUNTERS).map(name => `<button type="button" class="filter" data-counter="${name}" aria-pressed="${counter === name}">${say(`shop.${name}`)}</button>`).join('')}</div>
<ul class="wares">${WARES.filter(each => COUNTERS[counter].includes(each.kind)).map(each => `<li><button type="button" class="ware" data-ware="${each.id}" aria-pressed="${picked === each.id}">${picture(each.id)}<span>${say(`ware.${each.id}`)}</span><small>${worn(each) ? say('shop.inUse') : purse.owns(each.id) ? say('shop.owned') : `${picture('coin')}${number(each.price)}`}</small></button></li>`).join('')}</ul>
<div class="shop-foot"><p role="status">${escapeHtml(message || (!one ? t('shop.how') : owned || short <= 0 ? t('shop.trying', { name:t(`ware.${one.id}`) }) : t('shop.short', { n:number(short) })))}</p>${one ? `<button type="button" class="btn primary" data-take${worn(one) || !owned && short > 0 ? ' disabled' : ''}>${worn(one) ? say('shop.inUse') : owned ? say('shop.use') : say('shop.buy', { n:number(one.price) })}</button>` : ''}</div>`;
  }
  function take() {
    const one = ware(); if (!one) return;
    const name = t(`ware.${one.id}`), buying = !purse.owns(one.id), bought = buying && purse.buy(one.id);
    const used = (!buying || bought) && (AT[one.kind] ? look.save(wearing(one)) : purse.use(one.id));
    // Only what is kept has been bought or changed.
    message = buying && !bought ? t('shop.notBought') : [...(bought ? [t('shop.thanks', { name })] : used ? [t('shop.changed', { name })] : []), ...(used ? [] : [t('notice.notKept')])].join(' ');
    if (!used) failed(); if (bought) atmosphere.present(); show(); paint(); get('shop').querySelector(`[data-ware="${one.id}"]`)?.focus();
  }
  get('shop')?.addEventListener?.('click', event => {
    const on = name => event.target.closest(`[data-${name}]`);
    if (on('take')) return take();
    const next = on('counter')?.dataset.counter, chosen = on('ware')?.dataset.ware; if (!next && !chosen) return;
    message = ''; if (next) { counter = next; picked = null; } else picked = chosen;
    show(); paint(); get('shop').querySelector(next ? `[data-counter="${next}"]` : `[data-ware="${chosen}"]`)?.focus({ preventScroll:true });
  });
  return {
    open(name) { if (name) counter = name; picked = null; message = ''; paint(); show(); },
    close() { if (picked) { picked = null; show(); } },
    spot:() => SPOTS[counter],
    // The reader as they would look, while clothes are tried on.
    look() { const one = ware(); return one && AT[one.kind] ? wearing(one) : null; },
  };
}
