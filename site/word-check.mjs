// Twenty words in about a minute: does the reader know each? Four of them do not exist, so that guessing shows.
// What comes out is only where to begin counting; it can be left at any word and done again whenever one likes.
import { escapeHtml } from './data.mjs';

const KEY = 'lingtype-vocabulary';
// From each stretch of the commonest families, words that a reader of English meets as such: no names, nothing that looks like an ending.
export const BANDS = [
  [300, 600, 'blow careful doubt during general listen manner pleasant reason straight weather'],
  [600, 1000, 'belong bend complete curious effort faint path pause slight travel shadow'],
  [1000, 1500, 'bless chin examine forehead heel hollow narrow prevent seek stern swallow weary'],
  [1500, 2000, 'claim conceal cost frown gloomy lend scatter shriek stoop suspect trap vain'],
  [2000, 3000, 'ambition conscious critical dazzle falter impress mercy mist resist resolve stagger summon'],
  [3000, 4500, 'blunder bustle condemn grudge haughty impose meek quest snarl tickle vital'],
].map(([from, to, words]) => ({ from, to, words:words.split(' ') }));
export const MADE_UP = 'plandle morvish blenter sarple norple fronish pellish drimble hoskle brasker sordle quenter'.split(' ');
const PICKED = [2, 3, 3, 3, 3, 2], FAKES = 4;

export const validVocabulary = value => Boolean(value) && typeof value === 'object' && Number.isInteger(value.size) && value.size >= 300 && value.size <= 4500 && typeof value.at === 'string' && value.at.length <= 40;
export function readVocabulary(storage) { try { const value = JSON.parse(storage?.getItem(KEY) || 'null'); return validVocabulary(value) ? value : null; } catch { return null; } }
export function saveVocabulary(storage, size, at = new Date().toISOString()) { try { storage.setItem(KEY, JSON.stringify({ size, at })); return true; } catch { return false; } }

const shuffled = (list, random) => { const all = [...list]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } return all; };
// The first word is an easy one, and the others come in no order.
export function pickWords(random = Math.random) {
  const real = BANDS.flatMap(({ words }, band) => shuffled(words, random).slice(0, PICKED[band]).map(word => ({ word, band }))), [first, ...rest] = real;
  return [first, ...shuffled([...rest, ...shuffled(MADE_UP, random).slice(0, FAKES).map(word => ({ word, band:-1 }))], random)];
}
// How many families that makes. Whoever claims to know words that do not exist is believed so much less about the others.
export function judge(answers) {
  const share = band => { const asked = answers.filter(one => one.band === band); return asked.length ? asked.filter(one => one.known).length / asked.length : 0; };
  const guessing = share(-1);
  const size = BANDS.reduce((sum, { from, to }, band) => sum + (to - from) * (guessing < 1 ? Math.max(0, (share(band) - guessing) / (1 - guessing)) : 0), 300);
  return { size:Math.round(size / 100) * 100, guessed:answers.filter(one => one.band === -1 && one.known).length };
}

export function createWordCheck({ get, t, storage, advice, done, go, random = Math.random }) {
  const box = get('word-check'); let asked = [], answers = [], onto = null, gone = false;
  const number = n => n.toLocaleString();
  function ask() {
    const at = answers.length;
    get('check-body').innerHTML = `<p class="check-count">${at + 1}／${asked.length}</p><p id="check-word" class="check-word" lang="en" aria-live="assertive">${escapeHtml(asked[at].word)}</p>`;
    get('check-foot').innerHTML = `<button type="button" class="btn" data-check="no" aria-describedby="check-word"><kbd>←</kbd>${escapeHtml(t('check.no'))}</button><button type="button" class="btn primary" data-check="yes" aria-describedby="check-word">${escapeHtml(t('check.yes'))}<kbd>→</kbd></button><button type="button" class="btn-quiet" data-check="skip">${escapeHtml(t('check.skip'))}</button>`;
  }
  function begin(show = () => {}) {
    asked = pickWords(random); answers = []; onto = null;
    get('check-title').textContent = t('check.title'); get('check-note').textContent = t('check.how', { n:asked.length }); ask();
    show(); box.querySelector('[data-check="yes"]')?.focus();
  }
  function answer(known) {
    if (answers.length >= asked.length) return;
    answers.push({ ...asked[answers.length], known });
    if (answers.length < asked.length) { const had = document.activeElement?.dataset?.check; ask(); box.querySelector(`[data-check="${had === 'no' ? 'no' : 'yes'}"]`)?.focus(); return; }
    const { size, guessed } = judge(answers);
    // Whoever knows every word that does not exist has told nothing about the others: what was found before stays.
    if (guessed === FAKES) {
      get('check-title').textContent = t('check.unsure'); get('check-note').textContent = '';
      get('check-body').innerHTML = `<p>${escapeHtml(t('check.unsureWhy', { n:guessed }))}</p>`;
      get('check-foot').innerHTML = `<button type="button" class="btn primary" data-check="again">${escapeHtml(t('check.again'))}</button><button type="button" class="btn" data-check="close">${escapeHtml(t('check.close'))}</button>`;
      box.querySelector('[data-check]').focus(); return;
    }
    const stored = saveVocabulary(storage, size);
    done(size); onto = advice();
    get('check-title').textContent = t('check.result');
    get('check-body').innerHTML = `<p class="check-size">${escapeHtml(t('check.size', { n:number(size) }))}</p>${guessed ? `<p>${escapeHtml(t('check.guessed', { n:guessed }))}</p>` : ''}<p>${escapeHtml(t(stored ? 'check.use' : 'check.unsaved'))}</p>${onto ? `<p>${escapeHtml(t('check.advice', { title:onto.title }))}</p>` : ''}`;
    get('check-foot').innerHTML = `${onto ? `<button type="button" class="btn primary" data-check="go">${escapeHtml(t('check.go'))}</button>` : ''}<button type="button" class="btn${onto ? '' : ' primary'}" data-check="close">${escapeHtml(t('check.close'))}</button>`;
    get('check-note').textContent = ''; box.querySelector('[data-check]')?.focus();
  }
  box?.addEventListener('click', event => {
    const what = event.target.closest?.('[data-check]')?.dataset.check;
    if (what === 'yes' || what === 'no') answer(what === 'yes');
    else if (what === 'again') begin();
    else if (what === 'go') { const next = onto; box.close(); go(next); }
    else if (what || event.target === box) box.close();
  });
  box?.addEventListener('keydown', event => {
    // A key held down answers one word and not all of them.
    if (event.repeat && ['Enter', ' '].includes(event.key)) { event.preventDefault(); return; }
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key) || answers.length >= asked.length) return;
    event.preventDefault(); event.stopPropagation(); answer(event.key === 'ArrowRight');
  });
  box?.addEventListener('close', () => { if (!gone) return; gone = false; const from = box.returnTo; if (from?.isConnected && (document.activeElement === document.body || !document.activeElement)) from.focus(); });
  return {
    can:typeof box?.showModal === 'function',
    open(from = document.activeElement) {
      if (typeof box?.showModal !== 'function' || box.open) return;
      gone = true; box.returnTo = from; begin(() => box.showModal());
    },
    repaint() { if (box?.open) box.close(); },
  };
}
