import { lessons, selectPassageSelection, passageParts, splitSentences, nextPassageSelection, importedSections, escapeHtml, storedKey, tidyPasted } from './data.mjs';
import { wordEdit, articleResult, typedCounts, sessionStats, activeTypingEnd } from './typing.mjs';
import { wordPage, activeArticleWord, articleWords, practicedArticleWords, nextWordFocus } from './vocabulary.mjs';
import { readNotebook, saveNotebook, sentenceWith, addWord, removeWord, recordPractice, recordRecall, notebookLesson, dueWords, nextReviewTime, updateWordTranslation, recordMeeting, toRecognise, mayMeet, setKnown, readKnown, saveKnown, wholeWordOffset } from './notebook.mjs';
import { readCustomLessons, addCustomLesson, persistLessonRemoval, persistEditedCopy, readBuiltinWords, saveBuiltinWords } from './library.mjs';
import { editableLessonText, createEditedLessonCopy } from './lesson-edit.mjs';
import { readHistory, saveResult } from './history.mjs';
import { dayKey, readActivity, recordActivity, activitySummary, longestStreak } from './activity.mjs';
import { snapshotKey, saveSnapshot, readSnapshot, hasSnapshot, clearSnapshot, clearModeSnapshots, clearLessonSnapshots, hasModeSnapshots, lastArticleScope, draftStart, randomPassageSnapshots, wrongWordAt, comparison, bestResult, saveBest, passageId } from './practice.mjs';
import { setupViews } from './views.mjs';
import { sentenceAt, createSentenceInput, hardlyEnglish, passageTranslations, separatorPositions, typeable } from './sentences.mjs';
import { createWorkbook, readWorkbook, selectedArticleWords } from './workbook.mjs';
import { decodeSubtitleFile, parseSubtitles } from './subtitles.mjs';
import { translate, applyStatic, pickLanguage, dateLocale, languages } from './i18n.mjs';
import { setupLessonPreview } from './lesson-preview.mjs';
import { richText, plainText, formulaHtml, isFormula, figureEvents, figureAt, figureHtml, figuresInText, safeImage, cleanFormulas, cleanFigures } from './paper.mjs';
import { createPageRenderer, pageFigures, pdfKey } from './pdf-pages.mjs';
import { createTranslationCache, readTranslationCache } from './translation-cache.mjs';
import { requestTranslation } from './translation-request.mjs';
import { createTrail } from './trail.mjs';
import { availableLocalStorage, openLargeDatabase, createLargeStorage } from './storage.mjs';
import { acquireEditorLock } from './editor-lock.mjs';
import { createBackup, createBackupWithPdfs, readBackup, verifyBackup, verifyLegacyPdfCompatibility, hasUnverifiedPdfs, stageBackupRestore, applyStagedBackup, MAX_BACKUP_BYTES } from './backup.mjs';
import { cleanShelf, typingMinutes, coverColors, coverPicture, readVisitor, readCommentKey, createPublicationIdentity } from './community.mjs';
import { recordPublicPart, pendingPublicAttempts, drainPublicAttempts, queuePublicStart, pendingPublicStarts, drainPublicStarts, queuePublicRead, pendingPublicReads, drainPublicReads, withPublicAttemptTimeout } from './community-progress.mjs';
import { caretScrollOffset } from './caret-viewport.mjs';
import { createCommentTracker } from './comment-pending.mjs';
import { createCoverUploadQueue } from './cover-upload.mjs';
import { mountIcons } from './icons.mjs';
import { setupAtmosphere } from './atmosphere.mjs';
import { createNight } from './night.mjs';
import { createVeil } from './veil.mjs';
import { createLookup } from './lookup.mjs';
import { choicesFor, createMeet, kindOf, MOST, wordsToMeet } from './meet.mjs';
import { createHome } from './home.mjs';
import { createTables, tableOf } from './tables.mjs';
import { createLeaves } from './leaves.mjs';
import { arrive, place } from './turning.mjs';
import { createAsk } from './ask.mjs';
import { createParlour } from './parlour.mjs';
import { createCast } from './cast.mjs';
import { createPurse, LOOK, ROOM, WARES } from './purse.mjs';
import { firstPaint, firstPlace } from './decor.mjs';
import { createShop } from './shop.mjs';
import { picture } from './pixels.mjs';
import { createCompany } from './company.mjs';
import { glossed, glossedWords } from './glossary.mjs';
import { readSigned, sign, signaturesHtml } from './village.mjs';
import { faceHtml } from './faces.mjs';
import { common as smallWords } from './vocabulary.mjs';
import { gap as cutOut, hasPeople, targetWords } from './recall.mjs';
import { readCompanion, saveCompanion, feed, presents, goals, strokeOf } from './companion.mjs';
import { boardHtml } from './board.mjs';
import { createMarginPage, whereIs } from './margin-page.mjs';
import { createTableBooks } from './together-books.mjs';
import { levelNamed, levelOf } from './measure.mjs';
import { leaveBook, readLeft } from './way.mjs';
import { createBridge } from './bridge.mjs';
import { readReading, noteReading, forgetReading, readingSections, partOffsets, readingSpan, bookProgress, nextUnread, readingChapters, chapterPlace, bookUnit } from './reading.mjs';

const $ = (id) => document.getElementById(id);
const editorLock = await acquireEditorLock(globalThis.navigator?.locks);
if (!editorLock.acquired) {
  const code = pickLanguage(null, globalThis.navigator?.language);
  document.body.innerHTML = '';
  const main = document.createElement('main'), message = document.createElement('p'), retry = document.createElement('button');
  message.textContent = translate(code, 'lock.busy');
  retry.className = 'btn primary'; retry.type = 'button'; retry.textContent = translate(code, 'lock.retry');
  retry.addEventListener('click', () => globalThis.location.reload());
  document.body.className = 'lock-page'; main.innerHTML = picture('cat'); main.append(message, retry); document.body.append(main);
  await new Promise(() => {});
}
let storageError = false;
let reportStorageError = () => { storageError = true; };
let storage, database, restoreStatus = '';
// A browser that is full refuses to keep things. Whoever asked for it may undo it and say so (`warned`); if nobody does, the
// reader is told once, wherever they are, as soon as the page can speak.
let warned = false, refused = false, speaks = false;
function warnOnce() { refused = true; if (speaks) setTimeout(() => { if (warned) return; warned = true; announce(t('notice.storageFail'), 8000); }); }
const watched = box => ({ volatile:box.volatile === true, getItem:key => box.getItem(key), removeItem:key => box.removeItem(key), setItem(key, value) { try { box.setItem(key, value); } catch (error) { warnOnce(); throw error; } } });
const local = watched(availableLocalStorage(globalThis, () => reportStorageError()));
try {
  database = await openLargeDatabase(globalThis.indexedDB);
  storage = await createLargeStorage(local, database, () => reportStorageError());
} catch { storage = local; storageError = true; }
if (database && storage) {
  try {
    const staged = await database.read('pending-restore');
    if (staged !== null && staged !== undefined) {
      if (storage?.volatile || !storage?.flush) throw Object.assign(new Error('Storage unavailable'), {recoveryPending:true});
      await applyStagedBackup(storage, database, staged);
      restoreStatus = 'backup.done';
    }
  } catch (error) {
    if (error.recoveryPending) {
      const code = pickLanguage(null, globalThis.navigator?.language);
      document.body.innerHTML = '';
      const main = document.createElement('main'), message = document.createElement('p'), retry = document.createElement('button');
      message.textContent = translate(code, 'backup.recoveryBlocked');
      retry.className = 'btn primary'; retry.type = 'button'; retry.textContent = translate(code, 'lock.retry');
      retry.addEventListener('click', () => globalThis.location.reload());
      main.append(message, retry); document.body.append(main);
      await new Promise(() => {});
    }
    restoreStatus = 'backup.failed';
  }
}
const lessonSelect = $('lesson'), language = $('language'), exercise = $('exercise'), result = $('result');
try { language.value = pickLanguage(storage?.getItem('lingtype-language'), globalThis.navigator?.language); } catch { language.value = pickLanguage(null, globalThis.navigator?.language); }
const t = (key, vars) => translate(language.value, key, vars);
const { ask, sure, tell } = createAsk({ get:$, t });
reportStorageError = () => {
  storageError = true; warnOnce();
  const notice = $('workspace-notice');
  if (notice) { notice.textContent = t('notice.storageFail'); notice.hidden = false; }
};
// Server and parser messages are written in Chinese; other languages get a translated summary.
// The few values kept in Chinese with a book or a comment, in the reader's language.
const localText = value => storedKey(value) ? t(storedKey(value)) : value;
// The server explains in Chinese; what a browser says of a lost connection ("Failed to fetch") is for nobody.
const localError = (message, key) => language.value === 'zh' && /\p{Script=Han}/u.test(message) ? message : t(key);
applyStatic(globalThis.document, language.value);
mountIcons(globalThis.document);
if (!editorLock.protected && $('lock-warning')) { $('lock-warning').textContent = t('lock.unsupported'); $('lock-warning').hidden = false; }
if (restoreStatus && $('backup-message')) $('backup-message').textContent = t(restoreStatus);
if (storageError && $('workspace-notice')) { $('workspace-notice').textContent = t('notice.storageFail'); $('workspace-notice').hidden = false; }
const atmosphere = setupAtmosphere({ get:$, storage, t, returnToText:() => { if (!finished && !paused) $('typing')?.focus({ preventScroll:true }); }, onScene:() => { night.enter(); if (mode === 'article' && !finished && $('article-text')) paintArticle(); } });
const visitor = readVisitor(storage), commentKey = readCommentKey(storage);
// The reader's figure: one digit for each of its parts. Until it is dressed it follows from the visitor's own number.
const look = {
  read() { let saved; try { saved = storage?.getItem('lingtype-look'); } catch { /* storage is off */ } return LOOK.test(saved || '') ? saved : [...visitor.slice(0, 6)].map(digit => parseInt(digit, 16) % 8).join(''); },
  save(value) { try { storage?.setItem('lingtype-look', value); return true; } catch { notKept(); return false; } },
};
// A change that could not be kept has been undone, and that is said over whatever page is open.
function notKept() { warned = true; announce(t('notice.notKept'), 6000); }
const kept = done => { if (!done) notKept(); };
// Coins for reading and sharing. What is earned while typing is told once the reader is back in the world.
const purse = createPurse({ storage:local, chars:readCompanion(storage).chars, today:dayKey, paint:firstPaint(visitor), place:firstPlace(visitor) });
let earned = 0, sitting = { ms:0, chars:0 };
const petName = () => t(`ware.${purse.pet}`);
function paintPurse() { const box = $('purse'); if (box) box.innerHTML = `${picture('coin')}<b>${purse.coins.toLocaleString(dateLocale[language.value])}</b>`; }
function reward(kind, id) {
  const coins = purse.reward(kind, id); if (!coins) return;
  paintPurse(); waitingNews.push(t(`coins.${kind}`, { n:coins })); tellNews();
}
const shopkeeper = createShop({ get:$, t, number:value => value.toLocaleString(dateLocale[language.value]), purse, look, atmosphere, changed:() => { paintPurse(); home.moved(); tidied(); }, failed() { warned = true; } });
// What friends see follows a little after the last change, while the door is open.
let tidying;
function tidied() { clearTimeout(tidying); if (parlour.code) tidying = setTimeout(() => { if (parlour.code) parlour.open().catch(() => {}); }, 1500); }
function redecorated() { atmosphere.keep({ pet:purse.pet, room:purse.room }); tidied(); }
// The book in the reader's hands and how far into it they are, for those sitting with them.
let carried = { bookId:null, at:0, of:0 }, chosen = null, recentBook = null;
// The one chosen on purpose, at a book's own page, is not put down for a look into another, nor for one that is only offered.
let packed = null;
const takenAlong = () => chosen !== null && chosen === packed;
function offer(id) { if (!takenAlong()) { chosen = id; packed = null; } }
// The bookstore shows what is new on its own shelves; the library shows everything.
let shop = false, wantShop = false;
function carrying() {
  const reading = atmosphere.reading(), place = reading && mode === 'article' ? readerPlaceOf(readerPart()) : null;
  if (place) carried = { bookId:sharedIdOf(lesson()), at:place.n, of:place.total };
  // Read at home and then taken outside: the book shown in the corner is the one others see.
  if (!reading && takenAlong()) carried = { bookId:null, at:0, of:0 };
  if (!carried.of) { const item = [chosen, recentBook].map(id => id && lessons.find(one => one.id === id)).find(Boolean), first = !item && firstStory(); if (item) carried = carriedFrom(item); else if (first) return { ...carriedFrom(first), typing:false }; }
  return { ...carried, line:place ? margin.line() : '', typing:Boolean(reading && started !== null && !paused && !finished) };
}
// The id by which others can open a book too; none for a book only here, or one that has left the library.
const publicIdOf = item => item && !item.gone && BOOK_ID.test(item.publicId || '') ? item.publicId : null;
// A story of the house is on every reader's shelf, so it can be named to others as well. Of any other book here nothing is told.
const sharedIdOf = item => publicIdOf(item) || (item && !item.custom && !item.notebook && STORIES.includes(item.id) ? `story-${item.id}` : null);
const company = createCompany({ visitor, name:readerName, look:look.read, carrying, where:() => home.where(), pet:() => purse.pet, board:() => tables.laid, heard:words => home.heard(words), gone:one => home.gone(one), changed:() => { home.changed(); tables.news(); margin.beside(); } });
// What friends find in the reader's living room.
const parlour = createParlour({ storage:local, describe() {
  const days = Object.values(readActivity(storage)).filter(day => day.ms > 0), companion = readCompanion(storage), owners = readOwnerKeys();
  return { name:readerName(), look:look.read(), worn:companion.worn, room:{ pet:purse.pet, ...purse.room }, books:[...new Set(lessons.map(publicIdOf).filter(id => id && !owners[id]))].slice(0, 60), stats:{ chars:companion.chars, minutes:Math.floor(days.reduce((sum, day) => sum + day.ms, 0) / 60000), days:days.length } };
} });
// A character recommends a book from the library: one the reader shared, or one on their shelf.
const cast = createCast({ get:$, t, ask, storage:local, look, visitor, changed:() => home.changed(), books() {
  const owners = readOwnerKeys(), titles = new Map([...shelf.books.map(book => [book.id, book.title]), ...lessons.filter(publicIdOf).map(item => [item.publicId, item.title])]);
  return [...Object.keys(owners).filter(id => BOOK_ID.test(id)).map(id => ({ id, title:titles.get(id) || id.slice(0, 8), own:true })), ...[...titles].filter(([id]) => !owners[id]).map(([id, title]) => ({ id, title, own:false }))];
} });
// Where the world cannot be drawn there are no roads to walk, only a list of places.
const welcomes = ['world.welcome', 'world.welcomeTap'], homeText = (key, vars) => t(welcomes.includes(key) && document.documentElement?.dataset?.plain ? 'world.welcomePlain' : key, vars);
// What a table takes from the shelf and leaves there.
const tableBooks = createTableBooks({ storage, visitor, language:() => language.value, lessons:() => lessons, stories:() => STORIES.map(id => lessons.find(item => item.id === id)).filter(Boolean), shared:sharedIdOf, find:id => lessons.find(item => item.publicId === id),
  inHand() { const item = [chosen, recentBook].map(id => id && lessons.find(one => one.id === id)).find(one => one && !one.notebook); return item && !(STORIES.includes(item.id) && !nextUnread(item, readReading(storage)[item.id])) ? item : firstStory() || item || lessons.find(one => one.id === STORIES[0]); },
  translate:(list, code) => translationService.translate(list, code), meaning:word => wordMeaning(word), words:{ all:() => notebook, save(next) { notebook = next; storeNotebook(); } }, margins:() => margin,
  // A short book of the library by its name: the one on the shelf, or a copy to look into that is not put there.
  online:() => globalThis.navigator?.onLine !== false, async library(title) {
    const own = lessons.find(item => item.publicId && item.title === title); if (own) return { id:own.publicId, item:own };
    const ask = async address => { const response = await fetch(address); return response.ok ? response.json() : null; }, id = [...shelf.path, ...(await ask(`/api/workbooks?${new URLSearchParams({ query:title })}`))?.books || []].find(book => book.title === title)?.id, data = id && await ask(`/api/workbooks/${id}`); return data ? { id, item:readWorkbook(JSON.stringify(data)) } : null;
  },
  // Those who sit there see how far the book has come.
  // A book read to its end there is put down as on the page, and the next one is in hand.
  moved(item, goes, before) {
    if (goes) turnPageTo(item, before); const inHand = item.id === (chosen || recentBook), ended = !nextUnread(item, readReading(storage)[item.id]); if (ended && chosen === item.id) chosen = null;
    if (ended && currentView === 'world') renderMyShelf(); if (ended || inHand) carried = { bookId:null, at:0, of:0 };
  },
  rewarded(chars, ms, record) { const before = readCompanion(storage); record(); rewardTyping(before, chars, ms); } });
async function readOnFrom(passage) {
  if (!tableBooks.place(passage).item && await onShelf(passage.bookId) < 0) return;
  const { item, section, index } = tableBooks.place(passage); if (!item || !saveProgress()) return; offer(item.id); if (startReading(lessons.indexOf(item), section, index) !== false) showReader();
}
const copyText = text => globalThis.navigator.clipboard.writeText(text).then(() => true, () => false);
// Boards for two. What is new there is told in the world only, never over a book.
const tables = createTables({ get:$, t, language:() => language.value, visitor, name:readerName, storage:local, ask, atmosphere, copy:text => copyText(text), changed:() => home.changed(), across:() => home.across(), laidOut:() => company.sync(),
  notice(text) { if (currentView !== 'world' || globalThis.document?.hidden) return false; announce(text, 6000); return true; } });
const home = createHome({ get:$, t:homeText, language:() => language.value, atmosphere, company, cast, parlour, acts:{
  storage, books:tableBooks, goOn:readOnFrom, hear:(text, rate) => atmosphere.hear(text, rate), voice:() => document.documentElement.hasAttribute('data-voice'),
  petName, choices:purse.choices, trying:() => shopkeeper.look(), shopSpot:() => shopkeeper.spot(),
  room:() => purse.room, owned:() => WARES.filter(({ id, kind }) => [...ROOM, 'piece'].includes(kind) && purse.owns(id)), arrange(place) { kept(purse.arrange(place)); redecorated(); },
  paint(value, wall) { kept(purse.paint(value, wall)); redecorated(); }, use(id) { kept(purse.use(id)); redecorated(); },
  furniture() { $('nav-shop')?.click(); shopkeeper.open('furniture'); },
  announce:text => announce(text, 4200), hand:handBook, handCover, story() { const item = [chosen, recentBook].map(id => id && lessons.find(one => one.id === id)).find(Boolean) || firstStory(); return item && STORIES.includes(item.id) ? { id:`story-${item.id}`, spot:'all:0' } : null; }, signed:() => readSigned(local), sign(id) { const first = sign(local, id); if (first) reward('sign', id); else kept(readSigned(local).includes(id)); return first; }, wished() { reward('well', dayKey()); },
  // Some sentences to take turns at, from the page the reader is at; short stories fill up what is missing.
  passage(round) { const fit = text => splitSentences(text).map(piece => plainText(piece).replace(/\s+/g, ' ').trim()).filter(piece => piece.length >= 8 && piece.length <= 160 && !/[^ -~‘-‟…–—]/.test(piece)), item = [chosen, recentBook].map(id => id && lessons.find(one => one.id === id)).find(Boolean) || firstStory() || lessons.find(one => one.id === STORIES[0]) || lesson(), own = fit(item.id === lesson().id ? articleText : item.text || '');
    // The stories of the house follow one another, so another game goes on where the last one stopped.
    const from = STORIES.indexOf(item.id), tales = STORIES.map((_, i) => lessons.find(one => one.id === STORIES[(Math.max(0, from) + i) % STORIES.length])).filter(Boolean).flatMap(one => fit(one.text || '').map(piece => ({ piece, title:one.title }))), line = from < 0 && own.length >= 6 ? own.map(piece => ({ piece, title:item.title })) : from < 0 ? [...own.map(piece => ({ piece, title:item.title })), ...tales] : tales;
    const at = line.length > 6 ? round * 6 % line.length : 0, part = [...line.slice(at), ...line.slice(0, at)].slice(0, 6); return { title:part[0]?.title || item.title, pieces:part.map(one => one.piece) }; }, firstBook() { const book = firstNight(); return book ? { id:book.id, spot:'all:0' } : null; }, together:readTogether,
  // A game knows its book by the title alone; how hard that is stands in the text.
  seen:title => atmosphere.meaning(levelNamed(title, lessons, shelf.books, shelf.path)), meaning:async text => (await translationService.translate([text], language.value))[0] || '', // Typing in turns is reading too: the time of the game and one's own letters count for today.
  // A page opened again is shown the same finished game, which has been counted already.
  relayed(id, letters, seconds) { try { if (storage?.getItem('lingtype-relay') === id) return; storage?.setItem('lingtype-relay', id); } catch { /* storage is off */ } const before = readCompanion(storage), ms = seconds * 1000; recordActivity(storage, { ms, chars:letters }); rewardTyping(before, letters, ms); reward('relay', id); },
  copy:text => copyText(text), tables:() => tables.open(), table:code => tables.open(code), play:game => tables.sit(game), settle:game => tables.settle(game), owns:code => tables.own(code), tablesName:() => tables.label(), turns:() => tables.waits,
  page:name => $(`nav-${name}`)?.click(), book:id => { const story = id.startsWith('story-') ? lessons.findIndex(item => item.id === id.slice(6)) : -1; if (story < 0) openPublicBook(id); else openBook(story); }, read:readOn,
  review:() => reviewDue($('view-world'), 'home-message', renderMyShelf),
  library() { $('nav-public').click(); }, store() { wantShop = true; $('nav-public').click(); },
  title(name) { const book = shelf.books.find(book => book.title === name); if (book) openPublicBook(book.id); else { $('nav-public').click(); $('public-search').value = name; $('public-search').dispatchEvent(new Event('input', { bubbles:true })); } },
} });
// Marks at the margin and the week's reading. What is asked for here is set up further down.
const margin = createMarginPage({ get:$, t, language:() => language.value, storage, visitor, commentKey, name:readerName, company:() => company, stopped:() => restoringBackup, weekly:() => paintWeek(), hard:book => bridge.text(book),
  reported:{ has:id => reportedComments.has(id), add:id => reportedComments.add(id), delete:id => reportedComments.delete(id), keep:() => keepReported() },
  hear:text => atmosphere.hear(text), goTo:rereadHard, gone:book => BOOK_ID.test(book) && askBook(book), refocus() { if (!finished && !paused) $('typing')?.focus({ preventScroll:true }); } });
// Whether the translation of the sentence being typed is seen yet.
const veil = createVeil({ t, mode:() => atmosphere.meaning(levelOf(lesson())), rich:text => richText(text, articleFormulas) });
// A word of the page asked about where it stands, and kept with the sentence it stands in.
const lookup = createLookup({
  get:$, t, meaning:word => wordMeaning(word), hear:word => word && atmosphere.hear(word, .8), say:text => sayQuietly(text),
  busy:() => mode !== 'article' || finished || paused || currentView !== 'practice', has:word => notebook.some(entry => entry.word === word),
  caret:() => { const piece = sentenceAt(articleSentences, input.length); return { index:piece.index, place:input.length - piece.start }; },
  find:async word => (await translationService.translate([word], language.value))[0] || '',
  keep:keepWord,
});
function keepWord(word, sentence, meaning) {
  const item = lesson(), code = language.value, known = Object.fromEntries(['zh', 'ja', 'ko'].map((one, i) => [one, item.words?.find(entry => entry[0].toLowerCase() === word)?.[i + 1] || glossed(item.title, word, one) || '']));
  notebook = addWord(notebook, { word, sentence, source:item.notebook ? '' : item.title, translations:{ ...known, [code]:meaning || known[code] } });
  // Whoever keeps a word wants it back from those put away.
  if (knownWords.delete(word)) saveKnown(storage, knownWords);
  return storeNotebook();
}
// The notebook read as a text stays the text it was until it is opened again.
function storeNotebook() { const saved = saveNotebook(storage, notebook); if (!saved) setHint('result.pickStorage'); if (!lesson().notebook) syncNotebookLesson(); renderNotebook(); return saved; }

// ---- words met once more by their meaning: after a chapter, at the end of a text, and first of all in a review
const knownWords = readKnown(storage), metNow = new Set(); let readSince = '', prepared = '';
// How many words of a book are new to this reader, and the books between the first stories and a whole one.
const bridge = createBridge({ get:$, t, storage, lessons, notebook:() => notebook, knownWords, path:() => shelf.path, open:id => openPublicBook(id), read:id => readFirst(id), changed() { if (finished) paintResult?.(); renderShelf(); renderMyShelf(); } });
const putAway = () => new Set([...knownWords, ...(lesson()?.knownWords || []), ...notebook.filter(entry => entry.known).map(entry => entry.word)]);
const meet = createMeet({
  t, hear:word => atmosphere.hear(word, .8), say:text => sayQuietly(text), has:word => notebook.some(entry => entry.word === word),
  answered(one, right) {
    metNow.add(one.word); const had = notebook.some(entry => entry.word === one.word); atmosphere.chime(right ? 'sentence' : 'error');
    // One that was missed is kept, so that it comes back in a review.
    if (!had && right) return; if (!had) keepWord(one.word, one.sentence, one.meaning);
    notebook = recordMeeting(notebook, one.word, right); storeNotebook();
  },
  keep(one) { keepWord(one.word, one.sentence, one.meaning); notebook = recordMeeting(notebook, one.word, true); storeNotebook(); markPicked(); },
  known(word) { metNow.add(word); if (notebook.some(entry => entry.word === word)) { notebook = setKnown(notebook, word, true); storeNotebook(); } else { knownWords.add(word); if (!saveKnown(storage, knownWords)) setHint('result.pickStorage'); } },
});
function toMeet(text) {
  const words = new Set(practicedArticleWords(text, text.length)), away = putAway(), noted = new Map(notebook.map(entry => [entry.word, entry]));
  return wordsToMeet(splitSentences(text), { title:lesson().title, chosen:(lesson().words || []).map(([word]) => word.toLowerCase()).filter(word => words.has(word)),
    kept:notebook.filter(entry => mayMeet(entry) && (words.has(entry.word) || /[ -]/.test(entry.word) && wholeWordOffset(text, entry.word) >= 0)).map(entry => entry.word).reverse(),
    skip:word => away.has(word) || metNow.has(word) || noted.has(word) && !mayMeet(noted.get(word)) }).slice(0, 8);
}
// Meanings are asked for together, and not waited for long.
async function questionsFor(words, most = MOST) {
  const code = language.value, missing = words.filter(({ word }) => !wordMeaning(word)).map(({ word }) => word);
  if (missing.length) await Promise.race([translationService.translate(missing, code).catch(() => []), new Promise(resolve => setTimeout(resolve, 4000))]);
  if (language.value !== code) return [];
  const at = languageIndex(), pool = [...lessons.flatMap(item => item.words || []), ...glossedWords(), ...notebook.map(entry => [entry.word, entry.translations.zh, entry.translations.ja, entry.translations.ko])].filter(row => row?.[at]).map(row => ({ word:row[0].toLowerCase(), meaning:row[at], kind:kindOf(row[0].toLowerCase(), row[at], code, row) })), questions = [];
  for (const { word, sentence } of words) {
    if (questions.length === most) break;
    const meaning = wordMeaning(word), known = [...pool.filter(one => one.word === word).map(one => one.meaning), translationService.get(word, code)], quiz = meaning && choicesFor(word, meaning, pool, code, { known });
    if (quiz) questions.push({ word, sentence, meaning, ...quiz });
  }
  return questions;
}
// Near the end of a text the meanings are fetched, so that nobody waits for them there.
function prepareMeeting() {
  if (mode !== 'article' || prepared === articleText || articleText.length - input.length > 240) return;
  prepared = articleText; const missing = toMeet(readSince + articleText).filter(({ word }) => !wordMeaning(word)).map(({ word }) => word); if (missing.length) translationService.translate(missing, language.value).catch(() => []);
}
// Between two chapters it stands over the new one, whose first letter puts it away.
let between = '';
async function meetBetween(text) {
  between = text; const run = loadRun, questions = await questionsFor(toMeet(text));
  if (run === loadRun && questions.length && !input.length && !finished && !paused && currentView === 'practice' && $('meet-float') && !document.querySelector?.('dialog[open]')) { night.hush(); meet.start($('meet-float'), questions, { floats:true, digits:!/^\d/.test(articleText), asked:keepCaretInView }); }
}
// On the result it is part of the page. Going on is never held up by it.
let resultMeeting = null;
async function meetAtEnd(words) {
  const box = $('result-meet'); if (!box) return;
  if (resultMeeting?.words === words && resultMeeting.code === language.value) { if (meet.open) meet.move(box); return; }
  const mine = resultMeeting = { words, code:language.value }; meet.close(); if (!words.length) return;
  if (words.some(({ word }) => !wordMeaning(word))) { box.hidden = false; box.innerHTML = `<p class="muted small">${escapeHtml(t('meet.wait'))}</p>`; }
  const questions = await questionsFor(words); if (resultMeeting !== mine || !finished) return;
  if (questions.length) { night.hush(); meet.start($('result-meet'), questions); } else $('result-meet').hidden = true;
}
const night = createNight({ get:$, t, atmosphere, lesson:() => lesson(), notebook:() => notebook, language:() => language.value, meaning:wordMeaning, keep:keepRecall, away:putAway,
  // Nothing is asked over a result, a pause, another page or another dialog.
  ready:() => currentView === 'practice' && !finished && !paused && $('lesson-chooser')?.hidden !== false && !globalThis.document?.querySelector?.('dialog[open]'),
  explain:words => translationService.translate(words, language.value).catch(() => []),
  translation:async sentence => (await translationService.translate([sentence], language.value))[0] || '' });
atmosphere.dress(readCompanion(storage).worn); atmosphere.keep({ pet:purse.pet, room:purse.room }); tidied();
// A visit opens in the world; pages open over it. A book being read opens from the shelf.
const initialHash = globalThis.location?.hash.slice(1) || 'world';
const initialView = /^book-[0-9a-f]{32}$/.test(initialHash) ? 'public' : /^home-[a-z0-9]{8}$/.test(initialHash) || tableOf(initialHash) ? 'world' : initialHash;
let currentView = initialView;
function keepShop() {
  if ($('view-public')?.dataset) $('view-public').dataset.shop = String(shop);
  if ($('public-heading')) $('public-heading').textContent = t(shop ? 'place.bookstore.title' : 'public.title');
  const sort = shop ? 'new' : 'likes'; if ($('public-sort') && (shop || shelfSort)) { $('public-sort').value = sort; $('public-sort').dispatchEvent?.(new Event('change', { bubbles:true })); } shelfSort = shop;
}
let shelfSort = false;
// Whoever goes about by keyboard goes on from the page that opened, and not from the top of the window. A focus that is still
// somewhere stays there, and after the mouse or a finger nothing is moved.
let byKey = false;
globalThis.document?.addEventListener?.('keydown', () => { byKey = true; }, true); globalThis.document?.addEventListener?.('pointerdown', () => { byKey = false; }, true);
const adrift = () => { const at = globalThis.document?.activeElement; return !at || at === document.body || at.id === 'main-content' || at.checkVisibility?.() === false; };
const THINGS = { practice:'chair', shelf:'shelf', import:'shelf', notebook:'slate', cat:'cat' };
function landing(name, before) {
  if (name === 'world') return $('talk')?.hidden === false ? null : $('world-things')?.querySelector?.(`[data-thing="${THINGS[before]}"]`) || $('world-things')?.querySelector?.('[data-thing="chair"]');
  const back = name === 'shelf' && before === 'practice' && $('shelf-books')?.querySelector?.(`.book[data-lesson="${Number($('preview-lesson')?.value)}"]`);
  // Never a field: that would open a phone's keyboard.
  return back || [...$(`view-${name}`)?.querySelectorAll?.('button,a[href],summary') || []].find(node => !node.disabled && node.tabIndex >= 0 && node.checkVisibility?.());
}
function follow(name, before, tries = 60) {
  if (!byKey || currentView !== name || name === 'practice' || !adrift()) return;
  const node = landing(name, before); node?.focus?.({ preventScroll:true });
  // Home and a page that is still loading have their buttons a moment later.
  if (adrift() && tries) globalThis.requestAnimationFrame?.(() => follow(name, before, tries - 1));
}
function enterView(name) {
  const before = currentView; currentView = name;
  if (name === 'public') { shop = wantShop; keepShop(); }
  wantShop = false;
  if (name !== 'practice' && started !== null && !paused && !finished) $('pause')?.click();
  if (name === 'notebook') renderNotebook();
  if (name === 'public') { showShelf(true); loadPublicBooks(); }
  if (['public', 'history'].includes(name)) margin.week.load();
  if (name === 'shelf' || name === 'world') renderMyShelf();
  if (name === 'cat') renderCompanionCard();
  if (name === 'shop') shopkeeper.open(); else shopkeeper.close();
  if (name === 'world') tables.arrive();
  // Back from a book: what this sitting came to, in one line.
  if (name === 'world') {
    const read = sitting.ms >= 10000 && sitting.chars >= 25 && t('session.sum', { chars:sitting.chars, wpm:Math.round(sitting.chars / 5 / (sitting.ms / 60000)) }), coins = earned && t('coins.typed', { n:earned });
    if (read || coins) home.tell('session.told', { text:[read, coins].filter(Boolean).join(' ') }); earned = 0; sitting = { ms:0, chars:0 };
  }
  // Charts are drawn at the page's width, known once it is shown; leaving a run above also counted its time.
  if (name === 'history') renderHistory();
  trail.to(name);
  follow(name, before);
}
// Back goes one step: from a book to its shelf, and only then to the world. `whole` goes all the way.
let whole = false;
function goWorld() { whole = true; try { $('nav-world')?.click(); } finally { whole = false; } }
$('nav-world')?.addEventListener?.('click', event => {
  if (!whole && bookComing()) { event.stopImmediatePropagation?.(); ++publicRun; trail.to('public'); loadPublicBooks(); return; }
  const up = whole ? null : currentView === 'import' || currentView === 'practice' && $('lesson-chooser')?.hidden === false ? 'nav-shelf' : currentView === 'public' && $('public-detail')?.hidden === false ? 'public-back' : null;
  if (up && $(up)) { event.stopImmediatePropagation?.(); $(up).click(); }
});
// How far the reader is from the house, for the browser's Back button.
const trail = createTrail({
  // A page can be open over a place out in the world, a book over the shelf it came from, and a window over any of them.
  steps() {
    const over = currentView === 'import' || currentView === 'practice' && $('lesson-chooser')?.hidden === false || currentView === 'public' && ($('public-detail')?.hidden === false || bookComing());
    return home.steps() + (currentView === 'world' ? 0 : over ? 2 : 1) + (globalThis.document?.querySelectorAll?.('dialog[open]').length || 0);
  },
  // A window over the page is closed first, in its own way; else it is what the button in the corner does.
  back() {
    // One Back closes one window, a question before the window it was asked over. Even one that is sending: the sending goes on.
    const dialog = $('ask-dialog')?.open ? $('ask-dialog') : [...document.querySelectorAll('dialog[open]')].at(-1);
    if (dialog) { if (dialog.id === 'recall-dialog') night.shut(); else dialog.close(); return; }
    closeMenu(); if (currentView !== 'world' || !home.turn()) $('nav-world')?.click();
  },
  open:openAddress,
});
const showView = setupViews($, enterView, initialView, { practice:'shelf', import:'shelf' }, name => home.visit(name));
let mode = 'article', wordIndex = 0, errors = 0, started = null, finished = false, input = '', articleText = '', articlePassageIndex = null, sentenceTranslations = null, translationRun = 0;
let timer = null, saveTimer = null;
let publicRun = 0, bookRun = -1;
// A book of the library that is on its way counts as open: else its page would come as a step nobody took.
const bookComing = () => currentView === 'public' && bookRun === publicRun;
let articleSentences = [], sentenceStarts = [];
// Where the text being typed starts in its section, the section's paragraphs,
// and whether typing it moves the book's bookmark.
let articleBase = 0, articleOffsets = [], readingTracked = false;
// Whether something in the book was still unread when this text was opened.
let bookUnread = false;
// A paper's formulas (drawn, not typed) and the positions where each of its figures becomes the one shown.
let articleFormulas = [], paperFigures = [], shownFigure, figureOpen = true, pinnedFigure = null, figurePosition = 0;
const pdfPages = createPageRenderer(id => database?.read(pdfKey(id)));
let advanceArticleInput = () => '';
// The book that is being read by night.
let nightBook = null;
// Reading has just gone on to the next chapter by itself: the space or Enter meant for the end of the last one may still come.
let spare = false;
// The words that only just became wrong, and where.
let slips = [];
// The reader's own place in a book opened at a friend's page.
let guestOf = null;
// The page a text was left at for its words, to come back to.
let leftPage = null;
let autoSeparators = new Set();
let elapsedBase = 0, paused = false, activeKey = '', activeSettings = null, retryWords = null, pickerPage = 0, unfinishedSavePending = false;
const PASSAGE_PAGE_SIZE = 100;
let passageChoicePage = 0;
let passageOnlySaved = false;
let progressEdited = false;
// How much of this run's typing time and correct characters the daily practice already counts.
let activityLogged = { ms:0, chars:0, day:'' };
let wrongWords = new Set();
// A stopped practice can be resumed repeatedly. Remember what it already credited.
let creditedWords = new Set(), creditedMistakes = new Set();
let paintResult = null, hintKey = null, resultKeys = null;
// Texts finished one after another form a session; its totals are shown when the typist stops.
const newSession = () => ({ pieces:0, correct:0, total:0, time:0, wrong:new Set() });
let session = newSession(), loadRun = 0, keepSession = false, toastTimer = null;
let restoringBackup = false;
let deletingLesson = false;
let lessonEditSaving = false;
let publishingCount = 0;
let postingCommentCount = 0;
const translationCache = readTranslationCache(storage);
const cacheStorage = { getItem:key => storage?.getItem(key), setItem:(key, value) => { if (!restoringBackup) storage?.setItem(key, value); } };
const translationService = createTranslationCache(cacheStorage, requestTranslation, translationCache);
function passageWithEdits(item) {
  const base = passageTranslations(splitSentences(typeable(item.text)), articleSentences, item.translations?.[language.value], language.value);
  return base ? base.map((value, i) => translationService.get(articleSentences[i].trim(), language.value) || value) : null;
}
for (const item of lessons) { const words = readBuiltinWords(storage, item.id); if (words) item.words = words; }
lessons.push(...readCustomLessons(storage));
function persistLibrary() { if (restoringBackup || lessonEditSaving) return false; try { storage?.setItem('lingtype-custom-lessons', JSON.stringify(lessons.filter(item => item.custom))); return true; } catch { return false; } }
function persistWords(item) {
  // The notebook's lesson is only a copy of the notebook, which may be older than it: nothing is taken back from there.
  if (item.notebook) return saveNotebook(storage, notebook);
  return item.custom ? persistLibrary() : saveBuiltinWords(storage, item.id, item.words);
}
let notebook = readNotebook(storage);
const translatable = item => item.custom || item.notebook;
function syncNotebookLesson() {
  const currentId = lessons[Number(lessonSelect.value)]?.id, at = lessons.findIndex(item => item.notebook);
  const previous = at >= 0 ? lessons[at] : null;
  // Keep the result's source lesson until the reader leaves it, even if their
  // last notebook word is removed from that result. They may add it back.
  const keepResult = !notebook.length && previous && currentId === 'notebook' && activeSettings?.id === 'notebook' && finished && currentView === 'practice' && result.hidden === false;
  if (at >= 0) lessons.splice(at, 1);
  const firstImport = lessons.findIndex(item => item.custom);
  if (notebook.length || keepResult) lessons.splice(firstImport < 0 ? lessons.length : firstImport, 0, keepResult ? previous : notebookLesson(notebook, t('notebook.lesson')));
  updateLessonOptions();
  lessonSelect.value = String(Math.max(0, lessons.findIndex(item => item.id === currentId)));
}
// Picking a word anywhere keeps it in the notebook with the sentence it came from; unpicking takes it out.
function noteWords({ add = [], remove = [], text = articleText } = {}) {
  const item = lesson();
  for (const word of add) {
    const known = [word, '', '', ''].map((value, i) => i ? item.words?.find(entry => entry[0].toLowerCase() === word.toLowerCase())?.[i] || glossed(item.title, word.toLowerCase(), ['zh', 'ja', 'ko'][i - 1]) || '' : value);
    const row = item.words?.find(entry => entry[0].toLowerCase() === word.toLowerCase()); if (row) known.forEach((value, i) => { if (i && value) row[i] = value; });
    notebook = addWord(notebook, { word, sentence:plainText(sentenceWith(text, word), item.formulas), source:item.notebook ? '' : item.title, translations:{ zh:known[1], ja:known[2], ko:known[3] } });
  }
  for (const word of remove) notebook = removeWord(notebook, word);
  const saved = saveNotebook(storage, notebook);
  if (!saved) setHint('result.pickStorage');
  syncNotebookLesson();
  renderNotebook();
  return saved;
}
// The meaning a word is asked by, when it is known.
function wordMeaning(word, entry = null) {
  const code = language.value;
  return entry?.translations?.[code] || glossed(lesson()?.title, word, code) || lesson()?.words?.find(value => value[0].toLowerCase() === word)?.[languageIndex()]
    || notebook.find(value => value.word === word)?.translations?.[code] || translationService.get(word, code) || '';
}
// A word asked for from memory joins the notebook, with when to ask again. A question left open
// says nothing about a word that is already there.
function keepRecall(item, outcome) {
  const added = !notebook.some(entry => entry.word === item.word);
  if (!added && outcome === 'left') return;
  if (added) notebook = addWord(notebook, { word:item.word, sentence:item.sentence, source:lesson().notebook ? '' : lesson().title, translations:{ [item.language]:item.meaning || '' } });
  notebook = recordRecall(notebook, item.word, outcome !== 'alone');
  if (!saveNotebook(storage, notebook)) setHint('result.pickStorage');
  if (added) syncNotebookLesson();
  renderNotebook();
}
function lessonLabel(item) {
  return item.custom && /^[0-9a-f]{32}$/.test(item.publicId || '')
    ? `${item.title} · ${t('public.copyLabel', { id:item.publicId.slice(0, 8) })}` : item.title;
}
function updateLessonOptions() { lessonSelect.innerHTML = ''; lessons.forEach((item, i) => { const option = document.createElement('option'); option.value = i; option.textContent = lessonLabel(item); lessonSelect.append(option); }); }
updateLessonOptions();
syncNotebookLesson();
const lesson = () => lessons[Number(lessonSelect.value)];
let lessonPreview = null;
function updateSections() {
  const sectionSelect = $('section-mode'), current = sectionSelect.value; sectionSelect.innerHTML = '';
  // A long document is practised one part at a time; drawing all of it at once would slow typing.
  const long = lesson().sections?.length && lesson().text.length > LONG_TEXT;
  if (!long) { const all = document.createElement('option'); all.value = 'all'; all.textContent = t('section.all'); sectionSelect.append(all); }
  (lesson().sections || []).forEach((section, index) => { const option = document.createElement('option'); option.value = String(index); option.textContent = section.title; sectionSelect.append(option); });
  sectionSelect.value = long ? '0' : 'all';
  return current;
}
// From one round of words to the next the page left stays the same.
function leaveForWords() { if (mode === 'article') leftPage = input.length < articleText.length ? { ...activeSettings } : null; }
// Chooses the page a text is opened at and gives its paragraph: the one it was left at, or else where the reader is in the book.
// The text typed last is another page when a part was read aside, so it counts only for a book without a place.
function restoreArticleScope(item) {
  const scope = lastArticleScope(storage, item.id), page = leftPage?.id === item.id ? leftPage : null, whole = scope?.section === 'all' && item.sections?.length; leftPage = null;
  const place = page ? { ...page, index:page.passageIndex } : !item.notebook && !whole && placeInBook(item);
  if (place) { if (!page) guestOf = null; $('section-mode').value = place.section; $('passage-mode').value = place.passage; return place.index ?? null; }
  if (!scope) return null;
  const section = scope.section;
  if ((section === 'all' && !(item.sections?.length && item.text.length > LONG_TEXT)) || (/^\d+$/.test(section) && Number(section) < (item.sections?.length || 0))) $('section-mode').value = section;
  $('passage-mode').value = item.custom || scope.passage === 'from' ? scope.passage : 'full';
  return null;
}
// Where a book goes on: the passage left unfinished, then the next unread paragraph.
function placeInBook(item) {
  const entry = readReading(storage)[item.id], scope = entry?.scope; if (!entry) return null;
  if (scope && readingSections(item).some(section => section.value === scope.section)) {
    if (scope.passage === 'random' && Number.isInteger(scope.start) && item.custom) return { section:scope.section, index:scope.start, passage:'random' };
    const from = scope.passage === 'from', key = snapshotKey(item.id, 'article', scope.section, scope.passage, from ? `from:${scope.start}` : null);
    if ((scope.passage === 'full' || scope.start > 0) && hasSnapshot(storage, key)) return { section:scope.section, index:from ? scope.start : 0, passage:scope.passage };
  }
  const next = nextUnread(item, entry); if (!next) return null;
  const index = openedFrom(item, next.section, next.index); return { section:next.section, index, passage:index ? 'from' : 'full' };
}
const LONG_TEXT = 12000;
const BOOK_ID = /^[0-9a-f]{32}$/;
const languageIndex = () => ({ zh: 1, ja: 2, ko: 3 })[language.value];
const IDLE_MS = 6000;
const elapsed = () => elapsedBase + (started === null ? 0 : Math.max(0, activeTypingEnd(lastKeyAt, performance.now(), IDLE_MS) - started));
const formatTime = (ms) => { const sec = Math.floor(ms / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
const currentWords = () => retryWords || lesson().words;
// A hint remembers its key so it can be shown again in another language.
function setHint(key, vars) { hintKey = key ? [key, vars] : null; $('hint').textContent = key ? t(key, vars) : ''; }
const baseHint = () => paused ? 'hint.paused' : mode === 'word' ? 'hint.word' : 'hint.article';
const saveDraft = () => saveSnapshot(storage, activeKey, { input, wordIndex, errors, elapsed:elapsed(), articleText, articlePassageIndex, wrongWords:[...wrongWords], creditedWords:[...creditedWords], creditedMistakes:[...creditedMistakes], retryWords, activityLogged });
function saveProgress() {
  clearTimeout(saveTimer); saveTimer = null;
  if (restoringBackup) return false;
  if (!activeKey || (finished && !unfinishedSavePending)) return true;
  // Deleting all input can leave an older snapshot behind when no time was
  // accumulated (for example, one key followed by a long idle period).
  if (!input && !wordIndex && !errors && started === null && !elapsedBase) {
    if (!progressEdited) { unfinishedSavePending = false; return true; }
    const exists = hasSnapshot(storage, activeKey);
    const ok = exists !== null && (!exists || clearSnapshot(storage, activeKey));
    if (!ok) setHint('hint.saveFail');
    else unfinishedSavePending = false;
    return ok;
  }
  let ok = saveDraft();
  // A page opened aside is still one when the browser is opened again.
  if (ok) try { storage?.setItem('lingtype-last-practice', JSON.stringify(guestOf?.id === activeSettings.id ? { ...activeSettings, aside:true } : activeSettings)); } catch { ok = false; }
  if (ok && !noteCurrentReading()) ok = false;
  if (!ok) setHint('hint.saveFail');
  else unfinishedSavePending = false;
  return ok;
}
function noteCurrentReading(complete = false) {
  if (!readingTracked || !activeSettings) return true;
  const span = readingSpan(articleOffsets, articleBase, articleBase + (complete ? articleText.length : input.length));
  // After a finished passage the bookmark moves to the paragraph that follows it.
  const scope = complete ? null : { section:activeSettings.section, passage:activeSettings.passage, start:activeSettings.passageIndex ?? null };
  const noted = noteReading(storage, activeSettings.id, { section:activeSettings.section, at:complete ? span.at + 1 : span.at, read:span.read, scope });
  // On a page a friend asked for, what is read counts, but the reader's own bookmark stays where it was.
  return noted && guestOf?.id === activeSettings.id ? noteReading(storage, guestOf.id, { section:guestOf.section, at:guestOf.at, scope:guestOf.scope || null }) : noted;
}
function readerPart() { return readingTracked ? readingSpan(articleOffsets, articleBase, articleBase + input.length).at : null; }
// "第 3 段", or "第 3 句" in a text read sentence by sentence; with a total, "第 3／48 段".
const unitText = (unit, n, total = null) => t(`book.${unit === 'sentence' ? 'sentence' : 'part'}${total === null ? '' : 'Of'}`, { n, total });
function readerPlaceOf(part) {
  return part === null || !activeSettings ? null : chapterPlace(lesson(), activeSettings.section, part);
}
// What a section just finished is called: its chapter, or how far into the chapter it reached.
function readerPlace() {
  const place = readerPlaceOf(readerPart());
  if (!place) return lesson()?.title || '';
  if (place.last && !place.single) return place.title;
  return [place.single ? '' : place.title, unitText(place.unit, place.n, place.total)].filter(Boolean).join(' · ');
}
function renderReaderHeading() {
  const item = lesson();
  if ($('reader-title')) $('reader-title').textContent = item?.title || '';
  const crumb = $('reader-crumb'); if (!crumb || !item) return;
  const place = mode === 'article' ? readerPlaceOf(readerPart()) : null;
  crumb.textContent = mode === 'word' ? t('mode.word') : place ? [place.single ? '' : place.title, unitText(place.unit, place.n, place.total)].filter(Boolean).join(' · ') : '';
}
function scheduleProgress() { clearTimeout(saveTimer); saveTimer = setTimeout(saveProgress, 400); }
function resetClock() { clearInterval(timer); clearTimeout(saveTimer); timer = null; saveTimer = null; started = null; elapsedBase = 0; paused = false; }
function loadPractice(restore = true, initialRetry = null, initialArticle = null, initialPassageIndex = null, wordScope = null) {
  if (!keepSession) { session = newSession(); readSince = ''; }
  if (nightBook !== lesson().id) atmosphere.dawn();
  if (presence.id && presence.id !== lesson().publicId) { presence = { id:null, at:0 }; atmosphere.friends(0); }
  unfinishedSavePending = false;
  resetClock(); progressEdited = false; spare = false; activityLogged = { ms:0, chars:0, day:'' }; wordIndex = 0; errors = 0; finished = false; input = ''; retryWords = initialRetry; wrongWords = new Set(); creditedWords = new Set(); creditedMistakes = new Set(); sentenceTranslations = null; paintResult = null; ++translationRun; veil.clear(); lookup.close(); meet.close(); resultMeeting = null; loadRun++;
  const item = lesson(), sectionValue = $('section-mode').value || 'all', passageValue = $('passage-mode').value || 'full';
  activeSettings = { id:item.id, mode, section:sectionValue, passage:passageValue, ...(mode === 'word' && wordScope ? { wordScope } : {}) };
  activeKey = snapshotKey(item.id, mode, sectionValue, passageValue, mode === 'word' ? wordScope : null);
  const section = item.sections && sectionValue !== 'all' ? item.sections[Number(sectionValue)] : null;
  const source = typeable(section?.text || item.text);
  const parts = passageParts(source);
  let fromIndex = null;
  if (mode === 'article' && passageValue === 'from') {
    const scope = lastArticleScope(storage, item.id);
    fromIndex = Number.isInteger(initialPassageIndex) && initialPassageIndex >= 0 && initialPassageIndex < parts.length ? initialPassageIndex
      : scope?.passage === 'from' && scope.section === sectionValue && scope.index < parts.length ? scope.index : null;
    if (!fromIndex) { $('passage-mode').value = 'full'; return loadPractice(restore, initialRetry, initialArticle, null, wordScope); }
    activeKey = snapshotKey(item.id, mode, sectionValue, 'from', `from:${fromIndex}`);
    activeSettings.passageIndex = fromIndex;
  }
  const offsets = partOffsets(source);
  const randomArticle = mode === 'article' && item.custom && passageValue === 'random';
  let randomIndex = null, randomSaved = null;
  if (randomArticle) {
    const validSnapshots = randomPassageSnapshots(storage, item.id, sectionValue).map(entry => {
      const text = typeof entry.value?.articleText === 'string' ? typeable(entry.value.articleText).trim() : '';
      const index = Number.isInteger(entry.index) && parts[entry.index] === text ? entry.index : entry.key === snapshotKey(item.id, 'article', sectionValue, 'random') ? parts.indexOf(text) : -1;
      return {...entry, index};
    }).filter(entry => entry.index >= 0 && entry.index < parts.length);
    if (Number.isInteger(initialPassageIndex) && initialPassageIndex >= 0 && initialPassageIndex < parts.length) randomIndex = initialPassageIndex;
    else if (restore && validSnapshots.length) randomIndex = validSnapshots[validSnapshots.length - 1].index;
    else randomIndex = selectPassageSelection(source, 'random').index;
    randomSaved = restore ? [...validSnapshots].reverse().find(entry => entry.index === randomIndex) : null;
    activeKey = randomSaved?.key || snapshotKey(item.id, mode, sectionValue, passageValue, `part:${randomIndex}`);
    activeSettings.passageIndex = randomIndex;
    if (!passageOnlySaved) passageChoicePage = Math.floor(randomIndex / PASSAGE_PAGE_SIZE);
  }
  let saved = restore ? (randomArticle ? randomSaved?.value || null : readSnapshot(storage, activeKey)) : null;
  if (saved && mode === 'word') {
    const words = Array.isArray(saved.retryWords) ? saved.retryWords : item.words;
    const index = saved.wordIndex ?? 0;
    if (!Array.isArray(words) || words.some(word => !Array.isArray(word) || word.length !== 4 || word.some(value => typeof value !== 'string') || !word[0]) || !Number.isInteger(index) || index < 0 || index >= words.length || typeof saved.input !== 'string' || !words[index][0].startsWith(saved.input) || saved.input === words[index][0]) saved = null;
  }
  // An error-review snapshot can be the only word list for a lesson. If that
  // snapshot is invalid, do not try to render an empty word list; restore the
  // article scope instead, retaining any separate article progress.
  if (mode === 'word' && !saved && !initialRetry?.length && !item.words?.length) {
    mode = 'article';
    return loadPractice(restore, null, initialArticle, initialPassageIndex);
  }
  const chosen = randomArticle ? {text:parts[randomIndex], index:randomIndex} : fromIndex !== null ? {text:source.slice(offsets[fromIndex].start), index:null} : !saved && initialArticle === null ? selectPassageSelection(source, item.custom ? passageValue : 'full') : null;
  articleText = typeable((typeof saved?.articleText === 'string' && saved.articleText) || initialArticle || chosen?.text || source).trimEnd();
  const position = randomArticle ? randomIndex : saved ? saved.articlePassageIndex : initialArticle !== null ? initialPassageIndex : chosen?.index;
  articlePassageIndex = Number.isInteger(position) && position >= 0 && position < parts.length && parts[position] === articleText.trim() ? position : null;
  articleOffsets = offsets;
  articleBase = fromIndex !== null ? offsets[fromIndex].start : articlePassageIndex !== null ? offsets[articlePassageIndex].start : 0;
  // A whole text without its sections, or a passage saved from an older text, is not placed in the book.
  readingTracked = mode === 'article' && !item.notebook && !(item.sections?.length && sectionValue === 'all') && source.startsWith(articleText, articleBase);
  bookUnread = readingTracked && Boolean(nextUnread(item, readReading(storage)[item.id]));
  const savedSet = value => new Set(Array.isArray(value) ? value.filter(word => typeof word === 'string') : []);
  if (saved) {
    const oldText = typeof saved.articleText === 'string' ? saved.articleText : '';
    const oldInput = typeof saved.input === 'string' ? saved.input : '';
    input = mode === 'article' && oldText && typeable(oldText) !== oldText ? typeable(oldInput).slice(0, articleText.length) : oldInput.slice(0, mode === 'word' ? oldInput.length : articleText.length);
    wordIndex = Number.isInteger(saved.wordIndex) && saved.wordIndex >= 0 ? saved.wordIndex : 0; errors = Number.isFinite(saved.errors) && saved.errors >= 0 ? saved.errors : 0; elapsedBase = Number.isFinite(saved.elapsed) && saved.elapsed >= 0 ? saved.elapsed : 0; activityLogged = { ms:Math.min(elapsedBase, Math.max(0, Number(saved.activityLogged?.ms) || 0)), chars:Math.max(0, Number(saved.activityLogged?.chars) || 0), day:typeof saved.activityLogged?.day === 'string' ? saved.activityLogged.day : '' }; wrongWords = savedSet(saved.wrongWords); creditedWords = savedSet(saved.creditedWords); creditedMistakes = savedSet(saved.creditedMistakes); retryWords = Array.isArray(saved.retryWords) ? saved.retryWords : null; paused = true;
  }
  // A notebook is regenerated as words and review scores change. Keep this
  // practice's order stable across edits and reloads.
  if (mode === 'word' && item.notebook && !retryWords) retryWords = item.words.map(word => [...word]);
  articleSentences = splitSentences(articleText); autoSeparators = separatorPositions(articleSentences);
  advanceArticleInput = createSentenceInput(articleSentences);
  articleFormulas = item.formulas || []; paperFigures = figureEvents(articleText, item.figures, section?.page ?? null); shownFigure = undefined; pinnedFigure = null; figurePosition = 0;
  sentenceStarts = []; let offset = 0; for (const sentence of articleSentences) { sentenceStarts.push(offset); offset += sentence.length; }
  sentenceTranslations = passageWithEdits(item);
  result.hidden = true; exercise.hidden = false;
  $('word-mode').classList.toggle('active', mode === 'word'); $('article-mode').classList.toggle('active', mode === 'article');
  $('word-mode').setAttribute('aria-pressed', String(mode === 'word')); $('article-mode').setAttribute('aria-pressed', String(mode === 'article'));
  margin.open(readingTracked ? { lesson:item.id, title:item.title, book:sharedIdOf(item), section:sectionValue, source, base:articleBase, offsets, sentences:articleSentences, starts:sentenceStarts, formulas:articleFormulas, repaint() { if (mode === 'article' && !finished) paintArticle(); } } : null);
  render(); updateMetrics(); updatePause();
  if (mode === 'article' && translatable(item) && !sentenceTranslations) prepareTranslation();
  if (unprepared?.lessonId === item.id && unprepared.code === language.value) prepareFullTranslation(unprepared.sentences, unprepared.code, unprepared.lessonId);
  if (mode === 'word' && (translatable(item) || retryWords) && currentWords()[wordIndex]) translateWord(item, currentWords()[wordIndex][0], language.value);
  if (saved) setHint('hint.restored');
}
function restart() {
  if (!canResumeNotebook()) return;
  if (!finished && (input || wordIndex || errors || elapsedBase || started !== null) && !sure(t('confirm.restart'), restart)) return;
  const exists = hasSnapshot(storage, activeKey);
  if (exists === null || (exists && !clearSnapshot(storage, activeKey))) { setHint('hint.saveFail'); return; }
  const repeat = retryWords, sameArticle = mode === 'article' ? articleText : null, samePosition = activeSettings.passage === 'from' ? activeSettings.passageIndex ?? null : articlePassageIndex;
  loadPractice(false, repeat, sameArticle, samePosition, activeSettings.wordScope); $('typing')?.focus?.({ preventScroll:true });
}
function setMode(value) { if (value === mode && !finished) return; if (!saveProgress()) return; if (value === 'word') leaveForWords(); mode = value; loadPractice(true, null, null, mode === 'article' ? restoreArticleScope(lesson()) : null); }
function updatePause() { if (!$('pause')) return; const label = t(paused ? 'action.resume' : 'action.pause'); $('pause').textContent = label; $('pause').setAttribute?.('aria-label', label); if ($('pause').dataset) $('pause').dataset.paused = String(paused); $('pause').insertAdjacentHTML?.('afterbegin', picture(paused ? 'play' : 'pause')); $('pause').disabled = finished; $('pause').hidden = finished; if ($('finish-now')) { $('finish-now').disabled = finished; $('finish-now').hidden = finished; } if ($('edit-translation')) $('edit-translation').disabled = finished || (mode === 'word' && !currentWords()?.[wordIndex]); if ($('typing')) $('typing').disabled = paused; if ($('focus-veil')) $('focus-veil').textContent = t(paused ? 'hint.paused' : 'focus.click'); }
function renderPassageChoices() {
  const select = $('passage-choice'), label = $('passage-choice-label'), navigation = $('passage-navigation');
  if (!select || !label || !navigation) return;
  const item = lesson(), visible = item.custom && mode === 'article' && activeSettings.passage === 'random';
  label.hidden = !visible; navigation.hidden = !visible;
  if (!visible) return;
  const section = item.sections && activeSettings.section !== 'all' ? item.sections[Number(activeSettings.section)] : null;
  const pieces = passageParts(typeable(section?.text || item.text));
  const snapshots = randomPassageSnapshots(storage, item.id, activeSettings.section), saved = new Set();
  const legacyKey = snapshotKey(item.id, 'article', activeSettings.section, 'random');
  for (const entry of snapshots) {
    const text = typeof entry.value?.articleText === 'string' ? typeable(entry.value.articleText).trim() : '';
    if (!text) continue;
    const index = Number.isInteger(entry.index) && pieces[entry.index] === text ? entry.index : entry.key === legacyKey ? pieces.indexOf(text) : -1;
    if (index >= 0) saved.add(index);
  }
  const savedIndices = passageOnlySaved ? [...saved].sort((a, b) => a - b) : null;
  const count = savedIndices ? savedIndices.length : pieces.length;
  const pages = Math.max(1, Math.ceil(count / PASSAGE_PAGE_SIZE));
  passageChoicePage = Math.max(0, Math.min(passageChoicePage, pages - 1));
  const start = passageChoicePage * PASSAGE_PAGE_SIZE, end = Math.min(start + PASSAGE_PAGE_SIZE, count);
  const pageIndices = savedIndices ? savedIndices.slice(start, end) : Array.from({length:end - start}, (_, index) => start + index);
  select.innerHTML = '';
  if (!pageIndices.includes(articlePassageIndex)) {
    const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = t('passage.choose'); select.append(placeholder);
  }
  for (const index of pageIndices) {
    const option = document.createElement('option'); option.value = String(index);
    option.textContent = t(saved.has(index) ? 'passage.savedPart' : 'passage.part', { n:index + 1 }); select.append(option);
  }
  select.value = pageIndices.includes(articlePassageIndex) ? String(articlePassageIndex) : '';
  $('passage-prev').disabled = passageChoicePage === 0; $('passage-next').disabled = passageChoicePage === pages - 1;
  $('passage-page').textContent = `${count ? start + 1 : 0}–${end} / ${count}`;
  $('passage-number').max = String(pieces.length); $('passage-number').value = String((articlePassageIndex ?? 0) + 1);
}
function render() {
  const item = lesson();
  if ($('delete-lesson')) $('delete-lesson').hidden = !item.custom;
  if ($('edit-lesson')) $('edit-lesson').hidden = !!item.notebook;
  $('word-mode').disabled = !item.words?.length && !(mode === 'word' && retryWords?.length);
  renderPicker(); renderVocabulary();
  $('passage-label').hidden = !item.custom || mode !== 'article';
  renderPassageChoices();
  $('section-label').hidden = !item.sections?.length || mode !== 'article';
  if ($('publish-workbook')) $('publish-workbook').hidden = Boolean(item.notebook);
  const source = $('source-info'); const validSource = /^https?:\/\/[^\s]+$/.test(item.sourceUrl || ''); source.hidden = !validSource && !item.edited; source.textContent = '';
  if (item.edited) source.append(document.createTextNode(t('lessonEdit.edited')));
  if (validSource) {
    const link = document.createElement('a'); link.href = item.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = t('source.link');
    const attribution = (item.category === 'arxiv' || item.edited) ? [item.edited ? localText(item.source) : '', (item.authors || []).filter(Boolean).join(', '), localText(item.license) || (item.category === 'arxiv' ? t('source.license') : '')].filter(Boolean).join(' · ') : '';
    source.append(...(item.edited ? [document.createTextNode(' · ')] : []), link, ...(attribution ? [document.createTextNode(` · ${attribution}`)] : []));
  } else if (item.edited) {
    const attribution = [localText(item.source), (item.authors || []).filter(Boolean).join(', '), localText(item.license) || ''].filter(Boolean).join(' · ');
    if (attribution) source.append(document.createTextNode(` · ${attribution}`));
  }
  $('progress').textContent = mode === 'word' ? t('progress.word', { i:wordIndex + 1, n:currentWords().length }) : '';
  setHint(baseHint());
  if (mode === 'word') {
    const word = currentWords()[wordIndex];
    exercise.innerHTML = `<div class="typing-stage word-stage" id="typing-stage"><h2 class="word-text" id="word-text">${escapeHtml(word[0])}</h2><div class="focus-veil" aria-hidden="true"><span id="focus-veil">${escapeHtml(t(paused ? 'hint.paused' : 'focus.click'))}</span></div><input class="typing-overlay word-input" id="typing" aria-label="${escapeHtml(t('typing.word'))}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escapeHtml(input)}"></div><p class="translation">${escapeHtml(word[languageIndex()] || t('word.noTranslation'))}</p><button class="btn-quiet translation-edit" id="edit-translation" type="button">${escapeHtml(t('translation.edit'))}</button><button class="btn-quiet translation-edit" id="retry-current-translation" type="button" hidden>${escapeHtml(t('picker.retryTranslation'))}</button><div class="error-note" aria-live="polite"></div>`;
    keepTyping($('typing'), onWord); paintWord();
    $('retry-current-translation')?.addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true;
      try { await translateWord(item, word[0], language.value); } finally { button.disabled = false; }
    });
    updateCurrentWordTranslationStatus(item, word[0], language.value);
  } else {
    const translation = item.translations?.[language.value] || t('article.noTranslation');
    exercise.innerHTML = `<div class="typing-stage article-stage" id="typing-stage"><div class="article-text reader" id="article-text"></div><div class="focus-veil" aria-hidden="true"><span id="focus-veil">${escapeHtml(t(paused ? 'hint.paused' : 'focus.click'))}</span></div><textarea id="typing" class="typing-overlay caret-input" aria-label="${escapeHtml(t('typing.article'))}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea></div><div id="article-translation" class="article-translation">${escapeHtml(translation)}</div><button type="button" class="btn-quiet peek-all" id="peek-all" data-peek tabindex="-1" hidden>${escapeHtml(t('meaning.whole'))}<kbd>↓</kbd></button><p id="article-word-translation" class="article-word-translation"></p><button class="btn-quiet translation-edit" id="edit-translation" type="button">${escapeHtml(t('translation.edit'))}</button>${publicIdOf(item) ? `<button class="btn-quiet" id="share-quote" type="button">${escapeHtml(t('quote.open'))}</button>` : ''}<aside class="figure-panel" id="figure-panel" aria-label="${escapeHtml(t('figure.panel'))}" hidden></aside>`;
    shownFigure = undefined;
    $('figure-panel')?.addEventListener?.('click', onFigurePanel);
    $('share-quote')?.addEventListener?.('click', shareQuote);
    $('typing').value = input;
    if (item.custom && !sentenceTranslations) $('article-translation').textContent = '';
    keepTyping($('typing'), onArticle); paintArticle();
  }
  for (const type of ['paste', 'drop']) $('typing').addEventListener(type, blockPracticePaste);
  $('typing').addEventListener('beforeinput', event => {
    if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') blockPracticePaste(event);
  });
  $('typing').addEventListener('blur', () => { if (!finished) holdClock(); });
  $('typing').addEventListener('focus', event => { const field = event.target; field.setSelectionRange?.(field.value.length, field.value.length); keepCaretInView(); if (mode === 'article') paintArticleWord(sentenceAt(articleSentences, input.length)); });
  // In article mode the input is a small field at the caret, so clicking anywhere on the text focuses it.
  $('typing').addEventListener('keydown', event => { if (event.key === 'ArrowUp' && mode === 'article' && !finished && !event.repeat && !event.isComposing && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); hearLine(); }
    else if (event.key === 'ArrowDown' && mode === 'article' && !finished && !event.isComposing && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); if (!event.repeat) peekMeaning(); } });
  // A look at the translation does not take the reader away from the letter they are at.
  exercise.querySelectorAll?.('.typing-stage,#peek-all').forEach(node => node.addEventListener('mousedown', event => { if (event.target.closest?.('[data-peek]')) event.preventDefault(); lookup.press(event); }));
  $('peek-all')?.addEventListener('click', () => { peekMeaning(); $('typing').focus({ preventScroll:true }); });
  $('typing-stage')?.addEventListener('click', event => { if (finished) return lookup.close(); if (event?.target?.closest?.('[data-hear]')) hearLine(); if (event?.target?.closest?.('[data-peek]')) peekMeaning(); if (paused) return resumePractice(); if (mode === 'article' && lookup.click(event)) return; if (document.documentElement?.dataset?.askKeys) $('typing').blur(); $('typing').focus({ preventScroll:true }); });
  $('typing').addEventListener('input', () => askKeys(false));
}
async function prepareTranslation() {
  const run = ++translationRun, currentLanguage = language.value;
  const sentences = articleSentences.map(sentence => sentence.trim());
  const usable = sentence => translationService.get(sentence, currentLanguage);
  const fill = () => { sentenceTranslations = sentences.map(sentence => usable(sentence)); };
  // Translate from the current sentence onward in small batches, so the text being typed fills in first.
  const current = sentenceAt(articleSentences, input.length).index;
  const order = [...sentences.slice(current), ...sentences.slice(0, current)];
  const missing = [...new Set(order.filter(sentence => sentence && !usable(sentence)))];
  // Show what is already known at once (a video's subtitles, earlier sessions); the rest fills in as it arrives.
  fill(); paintArticle();
  if (!missing.length) { setHint(baseHint()); return; }
  // The banner above already counts the book's translations; the hint keeps its typing advice then.
  setHint($('translation-progress')?.hidden === false ? baseHint() : 'hint.translating');
  let failed = false, silent = 0;
  for (let offset = 0; offset < missing.length && silent < 2; offset += 8) {
    const batch = missing.slice(offset, offset + 8);
    const values = await translationService.translate(batch, currentLanguage, { ahead:offset > 0, wanted:() => run === translationRun && !finished });
    if (values.some(value => !value)) failed = true;
    if (run !== translationRun || mode !== 'article' || finished) return;
    fill(); paintArticle();
    // Nothing at all came back: the reader is told so now, and after a second time the rest is not asked for.
    silent = values.some(Boolean) ? 0 : silent + 1; if (silent && !sentenceTranslations.some(Boolean) && hintKey?.[0] !== 'hint.ime') setHint('hint.translateFail');
  }
  if (!sentenceTranslations.some(Boolean)) { sentenceTranslations = null; if (!lesson().translations?.[language.value]) $('article-translation').textContent = t('article.noTranslation'); paintArticle(); }
  // What stops the typing matters more than news of the translation.
  if (hintKey?.[0] !== 'hint.ime') setHint(!failed ? baseHint() : sentenceTranslations ? 'hint.translateSome' : 'hint.translateFail');
}
function blockPracticePaste(event) {
  event.preventDefault();
  setHint('hint.noPaste');
}
// The clock runs only while typing: it holds at the last keystroke after a pause or when focus leaves the text,
// and the next key starts it again.
let lastKeyAt = 0;
function startTimer() {
  const now = performance.now();
  if (started !== null && now - lastKeyAt > IDLE_MS) holdClock(lastKeyAt);
  lastKeyAt = now;
  if (started !== null) return;
  started = lastKeyAt;
  // Whoever types in another book has put down the one that was only offered next, so the chair and the corner go on with this one.
  if (mode === 'article' && !lesson().notebook && chosen !== lesson().id) offer(null);
  notePublicStart(); notePresence();
  timer = setInterval(() => { if (performance.now() - lastKeyAt > IDLE_MS) holdClock(lastKeyAt); else { updateMetrics(); notePresence(); } }, 1000);
}
function holdClock(at = performance.now()) {
  if (started === null) return;
  elapsedBase += Math.max(0, activeTypingEnd(lastKeyAt, at, IDLE_MS) - started); started = null; clearInterval(timer); timer = null;
  // Typing that stops (idle, focus away, pause) counts for today even if the run is never finished.
  // The saved progress remembers what was counted, so continuing later does not count it twice.
  if (!restoringBackup && logActivity() && !finished) scheduleProgress();
  updateMetrics();
}
function updateMetrics() {
  if (!$('live-time')) return;
  const time = elapsed();
  let wpm, accuracy, progress;
  let shownTime = time;
  if (mode === 'article') {
    const live = typedCounts(articleText, input, autoSeparators);
    shownTime = session.time + time;
    ({ wpm, accuracy } = sessionStats({ correct:session.correct + live.correct, total:session.total + live.total }, shownTime));
    // Nothing typed yet is not 0% accuracy.
    if (!session.total && !live.total) accuracy = '—';
    progress = articleText.length ? Math.round(Math.min(input.length, articleText.length) / articleText.length * 100) : 0;
  }
  else {
    const words = currentWords() || [];
    const correct = words.slice(0, wordIndex).reduce((sum, word) => sum + word[0].length, 0) + input.length;
    wpm = time > 0 ? Math.round(correct / 5 / (time / 60000) * 10) / 10 : 0;
    accuracy = null; progress = words.length ? Math.round(wordIndex / words.length * 100) : 0;
  }
  $('live-time').textContent = formatTime(shownTime);
  $('live-wpm').textContent = String(Math.round(wpm));
  $('live-accuracy').textContent = accuracy === null ? String(errors) : accuracy === '—' ? accuracy : `${accuracy}%`;
  $('live-accuracy-label').textContent = t(accuracy === null ? 'metric.errors' : 'metric.accuracy');
  $('live-progress').textContent = `${progress}%`;
  $('progress-bar').value = progress;
  renderReaderHeading();
}
// The field is typed at its end only. What an input method is still composing sits in the field as well, so the practice as it
// stood before is held until it is known what comes of it: English typed on a phone counts letter by letter, while the steps
// towards a Chinese, Japanese or Korean word are taken back.
let composing = null;
const holdPractice = () => ({ input, errors, wrongWords:new Set(wrongWords), slips, length:0, seen:null });
// Typing always continues at the end, wherever the arrow keys or select all have moved the unseen selection. It is put back only as
// something is about to be typed: until then a screen reader can go through the text, and a selection can be copied.
function caretToEnd(field) {
  const end = field.value.length; if (field.selectionStart !== end || field.selectionEnd !== end) field.setSelectionRange?.(end, end);
}
function keepTyping(field, onInput) {
  composing = null;
  field.addEventListener('input', onInput);
  field.addEventListener('keydown', event => {
    const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey && event.key !== 'Backspace';
    // Before an input method opens too: its composition begins where the caret is.
    if (!event.isComposing && !composing && !shortcut && (event.key?.length === 1 || ['Backspace', 'Delete', 'Enter', 'Process', 'Dead', 'Unidentified'].includes(event.key))) caretToEnd(field);
  });
  field.addEventListener('beforeinput', event => { if (!event.isComposing && !composing) caretToEnd(field); });
  field.addEventListener('cut', event => event.preventDefault());
  field.addEventListener('compositionstart', () => { composing = holdPractice(); });
  field.addEventListener('compositionend', () => {
    // The last step has usually been read already. Browsers that send one more input event after this one find nothing new in the field.
    if (composing && field.value !== composing.seen) onInput({ target:field, isComposing:true });
    if (input || composing?.late) spare = false;
    composing = null; if (field === $('typing') && !finished) field.value = input;
  });
}
// Letters the keyboard cannot mean for an English text are not mistakes: the practice is as it was, with a word on what to change.
// A dead key composes an accented letter, so that is refused as well unless the text has it; typed directly it is an ordinary slip.
const notEnglish = (text, composed) => (composed ? /[^\0-~]/ : /[^\0-\u024f]/).test(text);
function refuseTyping(field, held) {
  if (held) { ({ input, errors, slips } = held); wrongWords = new Set(held.wrongWords); }
  else field.value = input;
  setHint('hint.ime');
}
function onWord(e) {
  if (finished) return;
  const held = e.isComposing ? composing ??= holdPractice() : null, next = typeable(e.target.value);
  if (held) held.seen = e.target.value;
  if (notEnglish(next, held)) { refuseTyping(e.target, held); paintWord(); updateMetrics(); return; }
  if (next && hintKey?.[0] === 'hint.ime') setHint(baseHint());
  progressEdited = true;
  if (next.trim()) startTimer();
  const state = wordEdit(currentWords()[wordIndex][0], next);
  atmosphere.stroke(state.error ? 'error' : strokeOf(currentWords()[wordIndex][0], input, state.input));
  if (state.complete) atmosphere.sentence();
  input = state.input;
  if (state.error) { errors++; wrongWords.add(currentWords()[wordIndex][0]); e.target.value = ''; if (held) held.seen = ''; exercise.querySelector('.error-note').textContent = t('word.wrong'); paintWord(); updateMetrics(); scheduleProgress(); return; }
  if (state.complete) { wordIndex++; input = ''; if (wordIndex === currentWords().length) return finish(); render(); updateMetrics(); scheduleProgress(); if (translatable(lesson()) || retryWords) translateWord(lesson(), currentWords()[wordIndex][0], language.value); $('typing').focus(); return; }
  e.target.value = input; exercise.querySelector('.error-note').textContent = ''; paintWord(); updateMetrics(); scheduleProgress();
}
function paintWord() {
  const display = $('word-text'); if (!display) return;
  const words = currentWords();
  const start = Math.max(0, wordIndex - 4), end = Math.min(words.length, wordIndex + 16);
  display.innerHTML = words.slice(start, end).map((word, offset) => {
    const position = start + offset;
    if (position < wordIndex) return `<span class="correct">${escapeHtml(word[0])}</span>`;
    if (position > wordIndex) return escapeHtml(word[0]);
    return `<span class="current">${[...word[0]].map((char, index) => `<span class="${index < input.length ? 'correct' : index === input.length ? 'pending cursor' : 'pending'}">${escapeHtml(char)}</span>`).join('')}</span>`;
  }).join(' ');
}
function sentenceHtml(index, current) {
  const sentence = articleSentences[index], body = sentence.trimEnd(), gap = sentenceStarts[index] + body.length;
  // The space after a sentence is typed too: the caret waits on it, and a skipped one shows as a mistake.
  const waiting = input.length === gap, skipped = input.length > gap && !/\s/.test(input[gap]);
  const space = sentence.length === body.length ? '' : waiting || skipped ? `<span class="sep${skipped ? ' incorrect' : ''}${waiting ? ' cursor' : ''}"> </span>` : ' ';
  if (index > current) return `<span class="s up" data-s="${index}">${richText(body, articleFormulas)}</span>${space}`;
  // Typed sentences stay plain text except for mistakes; only the current sentence is drawn per character.
  let html = '', position = sentenceStarts[index];
  const target = index === current ? night.target(body) : '', asked = target ? cutOut(body, target)[0].length + sentenceStarts[index] : -1;
  for (const char of body) {
    const typed = position < input.length, wrong = typed && input.slice(position, position + char.length) !== char, here = position === input.length;
    const shown = isFormula(char) ? formulaHtml(articleFormulas[char.charCodeAt(0) - 0xE000]) : escapeHtml(char);
    html += index === current || wrong ? `<span class="${typed ? (wrong && !isFormula(char) ? 'incorrect' : 'correct') : ''}${here ? ' cursor' : ''}${asked >= 0 && position >= asked && position < asked + target.length ? ' target' : ''}">${shown}</span>` : shown;
    position += char.length;
  }
  return `<span class="s ${index === current ? 'current-sentence' : 'done-sentence'}${margin.look(index)}" data-s="${index}">${html}</span>${margin.dot(index)}${space}`;
}
// Show the current sentence and its translation as the reader advances.
// The sentence being typed, said aloud.
let heardLine = '';
function hearLine(piece = sentenceAt(articleSentences, input.length)) { heardLine = piece.text; atmosphere.hear(plainText(piece.text, articleFormulas)); }
// Hidden translations are looked behind with a key or a tap, and hidden again with the same key.
const sentenceDone = piece => input.length >= piece.start + piece.text.length;
function peekMeaning() {
  const piece = sentenceAt(articleSentences, input.length), translated = sentenceTranslations?.[piece.index];
  if (translated ? !veil.peek(piece.index, sentenceDone(piece)) : sentenceTranslations?.some(Boolean) || !veil.peekWhole()) return;
  paintArticle(); if (translated && veil.seen(piece.index)) sayQuietly(translated);
}
// Told to a screen reader only: on the page it is there to be seen.
function sayQuietly(text) { const node = $('reader-said'); if (node) node.textContent = plainText(text, articleFormulas); }
// Whoever first finds a translation hidden is told where that is set.
function tellMeaning() { if (atmosphere.reading() && !finished && mode === 'article' && atmosphere.meaning(levelOf(lesson())) !== 'always' && sentenceTranslations?.some(Boolean) && atmosphere.tell()) announce(t('meaning.told'), 9000); }
function paintArticle() {
  margin.at(input.length);
  const piece = sentenceAt(articleSentences, input.length);
  const translated = sentenceTranslations?.[piece.index], done = sentenceDone(piece); atmosphere.level(levelOf(lesson()));
  // The sentences on either side are there to be read, so the text is a page of a book and not one line at a time.
  const near = (from, to) => { const list = []; for (let i = Math.max(0, from); i <= Math.min(to, articleSentences.length - 1); i++) list.push(sentenceHtml(i, piece.index)); return list.join(''); }, whole = atmosphere.around(), parting = !piece.index && veil.parting(), before = !whole ? '' : parting ? `<span class="s done-sentence">${richText(parting.text, articleFormulas)}</span>` : near(piece.index - 2, piece.index - 1), past = veil.past(parting ? parting.translation : sentenceTranslations?.[piece.index - 1], piece.index - 1, !whole), after = whole ? near(piece.index + 1, piece.index + 3) : '';
  $('article-text').innerHTML = `${before && `<p class="beside before" lang="en">${before}</p>`}${past}<section class="para current"><p class="en">${sentenceHtml(piece.index, piece.index)}</p>${veil.now(translated, piece.index, done)}<button type="button" class="hear needs-voice" data-hear tabindex="-1" title="${escapeHtml(t('hear.key'))}" aria-label="${escapeHtml(t('hear.line'))}">${picture('hear')}</button></section>${after && `<p class="beside after" lang="en">${after}</p>`}`;
  if (atmosphere.aloud() && !finished && !paused && currentView === 'practice' && heardLine !== piece.text) hearLine(piece);
  paintFigure(piece.start + piece.text.length);
  const all = $('article-translation'), none = Boolean(sentenceTranslations?.some(Boolean)) || !all.textContent, veiled = !none && Boolean(lesson().translations?.[language.value]) && !veil.whole();
  all.hidden = none || veiled; if ($('peek-all')) $('peek-all').hidden = !veiled;
  tellMeaning(); lookup.painted();
  paintArticleWord(piece);
  // A text read sentence by sentence already shows "第 3／48 句" under its title.
  const counted = readerPlaceOf(readerPart())?.unit === 'sentence';
  $('progress').textContent = counted ? '' : t('progress.sentence', { i:piece.index + 1, n:articleSentences.length });
  placeCaret();
}
let articleWordHint;
function paintArticleWord(piece) {
  const element = $('article-word-translation');
  const word = element && !finished ? activeArticleWord(piece.text, input.length - piece.start) : '';
  const code = language.value;
  if (articleWordHint?.element === element && articleWordHint?.word === word && articleWordHint?.code === code) return;
  clearTimeout(articleWordHint?.timer);
  articleWordHint = { element, word, code };
  if (!element) return;
  element.textContent = '';
  if (!word) return;

  const known = lesson().words?.find(entry => entry[0].toLowerCase() === word)?.[languageIndex()]
    || notebook.find(entry => entry.word === word)?.translations?.[code] || glossed(lesson().title, word, code)
    || (smallWords.has(word) ? '' : translationService.get(word, code));
  const show = value => {
    if (value) element.innerHTML = `<span><strong lang="en">${escapeHtml(word)}</strong><span>${escapeHtml(value)}</span></span>`;
  };
  if (known) { show(known); return; }
  // The, a, in: a dictionary has nothing useful to say of these on their own.
  if (smallWords.has(word)) return;
  if (!input && document.activeElement !== $('typing')) {
    articleWordHint = null;
    return;
  }

  const hint = articleWordHint;
  hint.timer = setTimeout(async () => {
    if (finished || $('article-word-translation') !== element || articleWordHint !== hint) return;
    const [value] = await translationService.translate([word], code);
    if (!finished && $('article-word-translation') === element && articleWordHint === hint) show(value);
  }, 300);
}

// A paper shows the figure or table that the text being typed refers to, or the last one placed before it.
// A figure picked from the strip stays up until the text being typed reaches another figure.
function paintFigure(position, force = false) {
  const panel = $('figure-panel');
  if (!panel) return;
  figurePosition = position;
  const automatic = figureAt(paperFigures, position);
  if (pinnedFigure && pinnedFigure.base !== automatic) pinnedFigure = null;
  const index = pinnedFigure ? pinnedFigure.index : automatic;
  if (!force && index === shownFigure) return;
  shownFigure = index;
  const item = lesson(), listed = figuresInText(paperFigures), figure = index === null ? null : item.figures?.[index];
  panel.hidden = !listed.length;
  if (!listed.length) return;
  const strip = listed.length > 1 || !figure ? `<div class="figure-strip" aria-label="${escapeHtml(t('figure.strip'))}">${listed.map(i => {
    const entry = item.figures[i], thumb = safeImage(entry.images?.[0]);
    return `<button type="button" class="figure-chip${i === index ? ' current' : ''}" data-figure="${i}" aria-pressed="${i === index}">${thumb ? `<img src="${escapeHtml(thumb)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${escapeHtml(figureTitle(entry))}</span></button>`;
  }).join('')}</div>` : '';
  const content = figure ? `<div class="figure-content" title="${escapeHtml(t('figure.enlarge'))}">${figureHtml(figure, articleFormulas)}</div>` : '';
  panel.innerHTML = `<details${figureOpen ? ' open' : ''}><summary>${escapeHtml(figure ? figureTitle(figure) : t('figure.strip'))}</summary><div class="figure-body">${strip}${content}</div></details>`;
  panel.querySelector('details').addEventListener('toggle', event => { figureOpen = event.target.open; });
  panel.querySelector('.figure-chip.current')?.scrollIntoView?.({ block:'nearest', inline:'nearest' });
  if (figure?.kind === 'page') paintPage(item, figure.page, index);
}
const figureTitle = figure => figure.kind === 'page' ? t('figure.page', { n:figure.page }) : figure.label || t(figure.kind === 'table' ? 'figure.table' : 'figure.figure');
function onFigurePanel(event) {
  const chip = event.target.closest?.('.figure-chip');
  if (chip) {
    pinnedFigure = { index:Number(chip.dataset.figure), base:figureAt(paperFigures, figurePosition) };
    paintFigure(figurePosition, true);
    if (!finished && !paused) $('typing')?.focus({ preventScroll:true });
    return;
  }
  if (event.target.closest?.('.figure-content')) { event.preventDefault(); openFigureDialog(); }
}
// The figure opens large over the page; Esc or the close button returns to typing.
function openFigureDialog() {
  const dialog = $('figure-dialog'), content = document.querySelector('#figure-panel .figure-content');
  if (!dialog || !content || dialog.open) return;
  const figure = lesson().figures?.[shownFigure];
  $('figure-dialog-title').textContent = figure ? figureTitle(figure) : '';
  $('figure-dialog-body').innerHTML = content.innerHTML.replace(/ id="page-status"/g, '');
  $('figure-dialog-body').querySelectorAll('a').forEach(link => link.replaceWith(...link.childNodes));
  const original = content.querySelector('img')?.getAttribute('src') || '';
  $('figure-original').hidden = !original;
  if (original) $('figure-original').href = original; else $('figure-original').removeAttribute('href');
  dialog.showModal();
}
// A PDF page is drawn from the file kept in this browser; a newer figure may be shown before it is ready.
function paintPage(item, page, index) {
  const status = $('page-status');
  if (status) status.textContent = t('figure.pageLoading');
  pdfPages.page(item.id, page).then(url => {
    if (shownFigure !== index || lesson() !== item) return;
    const image = document.querySelector('#figure-panel .pdf-page'), link = document.querySelector('#figure-panel .pdf-page-link');
    if (!url) { $('page-status').textContent = t('figure.pageMissing'); return; }
    image.src = url; image.alt = t('figure.page', { n:page }); link.href = url; $('page-status').textContent = '';
  }, () => { if (shownFigure === index && $('page-status')) $('page-status').textContent = t('figure.pageFail'); });
}
// Keep the hidden input at the caret so the browser and phone keyboards follow the text being typed.
function placeCaret() {
  const field = $('typing'), caret = $('article-text')?.querySelector?.('.cursor');
  if (!field?.style || !caret || typeof caret.offsetTop !== 'number') return;
  field.style.left = `${caret.offsetLeft}px`; field.style.top = `${caret.offsetTop}px`;
  if (globalThis.document?.activeElement === field) keepCaretInView();
}
function keepCaretInView() {
  const box = $('article-text')?.querySelector?.('.cursor')?.getBoundingClientRect?.();
  const viewport = globalThis.visualViewport || { offsetTop:0, height:globalThis.innerHeight };
  const headerHeight = document.querySelector('.workspace-head')?.getBoundingClientRect().height || 0;
  // On a phone what is said nearby has a strip of its own at the foot of the window.
  const strip = $('talk')?.hidden === false ? parseFloat(globalThis.getComputedStyle?.(document.documentElement).getPropertyValue('--strip')) || 0 : 0;
  // The cards over a new chapter leave its first line to be read.
  const cards = meet.open && !finished && $('meet-float')?.checkVisibility?.() ? viewport.offsetTop + viewport.height - $('meet-float').getBoundingClientRect().top : 0, covered = viewport.height - cards > headerHeight + 80 ? Math.max(strip, cards) : strip;
  const offset = caretScrollOffset(box, { offsetTop:viewport.offsetTop, height:viewport.height - covered }, headerHeight);
  if (!offset) return;
  const smooth = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  globalThis.scrollBy?.({ top:offset, behavior:smooth ? 'smooth' : 'auto' });
}
function onArticle(e) {
  if (finished) return;
  const field = e.target, held = e.isComposing ? composing ??= holdPractice() : null, previousInput = input, from = held ? held.input : input;
  if (held) held.seen = field.value; else if (field.value === input) return;
  const known = new Set(wrongWords);
  // What is left of the text typed so far, and what came after it. A composition is read from its beginning each time.
  let kept = 0; while (kept < from.length && field.value[kept] === from[kept]) kept++;
  let added = typeable(field.value.slice(kept));
  // That one key is dropped before it counts for anything. A composition is read again at every step, so there it is dropped until it ends.
  if (spare) {
    const late = kept === from.length && /^\s/.test(added); if (late) added = added.slice(1);
    if (held) held.late ||= late; else spare = false;
    if (late && !added && input === from) { if (!held) field.value = input; return; }
  }
  // Enter is not a letter: where a space is due it stands for one, and anywhere else it does nothing.
  if (added === '\n' && kept === previousInput.length && articleText[kept] !== '\n') added = articleText[kept] === ' ' ? ' ' : '';
  const base = kept < from.length ? advanceArticleInput(from, from.slice(0, kept)) : from, next = added ? advanceArticleInput(base, base + added) : base;
  if (notEnglish(added, held) && next.slice(base.length) !== articleText.slice(base.length, next.length)) { refuseTyping(field, held); if (input !== previousInput) { paintArticle(); updateMetrics(); } return; }
  if (added && hintKey?.[0] === 'hint.ime') setHint(baseHint());
  progressEdited = true;
  const grown = held ? added.length > held.length : base.length + added.length > previousInput.length;
  // The field is left alone while an input method works in it, and brought in line when that is done.
  input = next; if (held) held.length = added.length; else field.value = input;
  const changedFrom = input.startsWith(previousInput) ? previousInput.length : 0;
  for (let i = changedFrom; i < input.length; i++) if (input[i] !== previousInput[i] && input[i] !== articleText[i]) { const word = wrongWordAt(articleText, i); if (word) wrongWords.add(word); }
  // Brought back in step after a slip: words that were only wrong because of it are taken off the list again.
  if (input.length > 0 && grown && !input.startsWith(previousInput)) { for (const { word } of slips) wrongWords.delete(word); let at = Math.max(0, previousInput.length - 8); while (at < previousInput.length && (previousInput[at] === articleText[at] || previousInput[at] === '\u0000')) at++; const word = wrongWordAt(articleText, at) || wrongWordAt(articleText, at - 1); if (word) wrongWords.add(word); slips = []; }
  else for (const word of wrongWords) if (!known.has(word)) slips = [...slips.slice(-3), { word, at:input.length - 1 }];
  if (input.length) startTimer();
  atmosphere.stroke(strokeOf(articleText, previousInput, input));
  if (input.length > previousInput.length && sentenceAt(articleSentences, input.length).index > sentenceAt(articleSentences, previousInput.length).index) atmosphere.sentence();
  paintArticle(); updateMetrics();
  const piece = sentenceAt(articleSentences, previousInput.length), ended = input.length >= articleText.length;
  if (atmosphere.meaning(levelOf(lesson())) === 'after' && sentenceDone(piece) && previousInput.length < piece.start + piece.text.length && sentenceTranslations?.[piece.index]) sayQuietly(sentenceTranslations[piece.index]);
  night.typed(piece, previousInput.length, input.length, ended);
  if (input.length && meet.open) meet.close(); prepareMeeting();
  if (ended) completeArticle(); else scheduleProgress();
}
// Daily practice counts what this run added since it was last counted: a run stopped early can be continued.
// The run itself counts once for each day it is typed on, however often it is paused, left and taken up again.
function logActivity() {
  const time = elapsed();
  const chars = mode === 'article' ? typedCounts(articleText, input, autoSeparators).correct : (currentWords() || []).slice(0, wordIndex).reduce((sum, word) => sum + word[0].length, 0) + input.length;
  if (time <= activityLogged.ms && chars <= activityLogged.chars) return false;
  const today = dayKey(new Date()), run = activityLogged.day !== today;
  const ms = Math.max(0, time - activityLogged.ms), typed = Math.max(0, chars - activityLogged.chars);
  // Read before today's record grows: a companion not yet saved starts from that record.
  const companion = readCompanion(storage);
  recordActivity(storage, { ms, chars:typed, run });
  rewardTyping(companion, typed, ms); sitting.ms += ms; sitting.chars += typed;
  activityLogged = { ms:Math.max(time, activityLogged.ms), chars:Math.max(chars, activityLogged.chars), day:today };
  return true;
}
const waitingNews = []; let unfed = 0;
function rewardTyping(before, chars, ms) {
  const { companion, arrived } = feed(before, chars + unfed), stored = saveCompanion(storage, companion);
  // Letters that could not be kept wait for the next time, and so does the present they bring.
  if (stored) unfed = 0; else { unfed += chars; arrived.length = 0; }
  earned += purse.typed(chars); paintPurse();
  const today = activitySummary(readActivity(storage)).today.ms, goal = companion.goal * 60000;
  const news = [
    ...(today >= goal && today - ms < goal ? [t('cat.goalDone')] : []),
    ...arrived.map(({ id }) => t('cat.arrived', { name:petName(), present:t(`cat.present.${id}`) })),
  ];
  if (stored) atmosphere.dress(companion.worn); if (arrived.length) tidied();
  waitingNews.push(...news); if (today >= goal) reward('goal', dayKey()); tellNews();
}
// Leaving the tab also counts the typing so far; news from it waits until the reader is back.
function tellNews() {
  if (!waitingNews.length || globalThis.document?.hidden) return;
  atmosphere.present(); announce(waitingNews.splice(0).join('\n'), 4200);
}
globalThis.document?.addEventListener?.('visibilitychange', tellNews);
// The last sentence has no next one to stay beside while its translation is read.
function lastSentence() {
  const index = articleSentences.length - 1, translation = mode === 'article' && atmosphere.meaning(levelOf(lesson())) !== 'always' && veil.seen(index, true) && sentenceTranslations?.[index];
  return translation ? { text:articleSentences[index].trim(), translation } : null;
}
// An early finish scores only what was typed and keeps the place, so practice can continue from it.
function finish(early = false, carryOn = null) {
  atmosphere.hush();
  logActivity();
  const notebookStored = notePractice(mode === 'word' ? currentWords().slice(0, early ? wordIndex : undefined).map(word => word[0]) : practicedArticleWords(articleText, early ? input.length : articleText.length));
  const progressStored = early ? saveProgress() : clearSnapshot(storage, activeKey);
  unfinishedSavePending = early && !progressStored;
  finished = true; const time = elapsed(); elapsedBase = time; started = null; clearInterval(timer); clearTimeout(saveTimer); timer = null; saveTimer = null; updateMetrics(); updatePause(); exercise.hidden = true; result.hidden = false;
  const wordChars = early ? currentWords().slice(0, wordIndex).reduce((sum, word) => sum + word[0].length, 0) + input.length : currentWords().reduce((sum, word) => sum + word[0].length, 0);
  const wordWpm = time > 0 ? Math.round(wordChars / 5 / (time / 60000) * 10) / 10 : 0;
  const resultStats = mode === 'article' ? articleResult(early ? articleText.slice(0, input.length) : articleText, input, time, autoSeparators) : null;
  const reached = mode === 'article' ? Math.round(input.length / articleText.length * 100) : Math.round(wordIndex / currentWords().length * 100);
  const record = { lessonId:lesson().id, title:lesson().title, mode, passage:passageId(mode === 'article' ? articleText : currentWords().map(w => w[0]).join(' ')), wpm:resultStats?.wpm ?? wordWpm, accuracy:resultStats?.accuracy ?? null, errors:mode === 'word' ? errors : resultStats.errors, elapsed:time, date:new Date().toISOString(), ...(early ? { partial:true } : {}) };
  if (!early) {
    notePublicFinish(record); if (!noteCurrentReading(true)) reportStorageError();
    // A book read to its end is put down, so the chair goes on to the next one. One taken along to be read again is kept until its last page.
    const atEnd = readingTracked && activeSettings.section === readingSections(lesson()).at(-1).value && articleBase + articleText.length >= (articleOffsets.at(-1)?.end ?? 0);
    if (chosen === lesson().id && (bookUnread || atEnd) && !nextUnread(lesson(), readReading(storage)[chosen])) chosen = null;
    // One taken along makes way for another once a page of that is read to its end, but not for a page opened aside, nor for a book with nothing left to read.
    else if (takenAlong() && mode === 'article' && !lesson().notebook && chosen !== lesson().id && guestOf?.id !== lesson().id && nextUnread(lesson(), readReading(storage)[lesson().id])) chosen = null;
  }
  const previous = comparison(readHistory(storage), record);
  const best = Math.max(bestResult(storage, record) ?? 0, record.wpm);
  const hasProgress = mode === 'article' ? input.length > 0 : wordIndex > 0 || input.length > 0 || errors > 0;
  const bestStored = !hasProgress || saveBest(storage, record);
  const historyStored = !hasProgress || saveResult(storage, record);
  // Reading a book goes straight on to the next section, adding up the
  // session; the result waits until the reader stops or the book ends. Any
  // failed save shows the result instead, so the reader sees the warning.
  if (carryOn && progressStored && bestStored && historyStored && notebookStored) {
    const counts = typedCounts(articleText, input, autoSeparators), place = readerPlace();
    session.pieces++; session.correct += counts.correct; session.total += counts.total; session.time += time;
    wrongWords.forEach(word => session.wrong.add(word));
    keepSession = true; const last = lastSentence(), section = $('section-mode').value; readSince += `${articleText}\n\n`;
    try { carryOn.run(); } finally { keepSession = false; }
    if (last) { veil.part(last.text, last.translation); paintArticle(); }
    announce(t('reading.done', { place, wpm:resultStats.wpm, accuracy:resultStats.accuracy }));
    atmosphere.finished();
    renderHistory();
    // A chapter ends where its section does, not with each piece of it.
    if ($('section-mode').value !== section) { const text = readSince; readSince = ''; void meetBetween(text); }
    if (paused) resumePractice(); else $('typing')?.focus();
    updateMetrics(); spare = !/^\s/.test(articleText.slice(input.length));
    return;
  }
  const wordCount = currentWords().length, practicedText = articleText, last = early ? null : lastSentence();
  // Only sentences read to their end are asked about.
  const meeting = mode === 'article' ? toMeet(readSince + articleSentences.filter((text, i) => sentenceStarts[i] + text.trimEnd().length <= input.length).join('')).slice(0, early ? 1 : undefined) : [];
  const multi = mode === 'article' && session.pieces > 0;
  const counts = mode === 'article' ? typedCounts(early ? articleText.slice(0, input.length) : articleText, input, autoSeparators) : null;
  const totalTime = multi ? session.time + time : time;
  const shown = multi ? sessionStats({ correct:session.correct + counts.correct, total:session.total + counts.total }, totalTime) : resultStats;
  const missed = mode === 'article' ? new Set([...session.wrong, ...wrongWords]) : wrongWords;
  const texts = session.pieces + (input.length ? 1 : 0);
  // From the end back, a few words of what was read that say something, with what they mean.
  // The words chosen for this lesson come first.
  const worth = [], away = putAway(), fresh = word => !away.has(word) && !missed.has(word) && !worth.includes(word) && !notebook.some(entry => entry.word === word);
  if (mode === 'article') {
    const typed = articleText.slice(0, early ? input.length : articleText.length), chosenWords = new Set((lesson().words || []).map(([word]) => word.toLowerCase())); worth.push(...practicedArticleWords(articleText, typed.length).filter(word => chosenWords.has(word) && fresh(word)));
    for (const piece of splitSentences(typed).slice(-40).reverse()) worth.push(...targetWords(piece, { title:lesson().title }).filter(word => fresh(word) && wordMeaning(word)).slice(0, 2));
  }
  renderHistory();
  paintResult = () => {
    const stats = mode === 'word' ? [[t('metric.wpm'), wordWpm], [t('metric.time'), formatTime(time)], [t('mode.word'), wordCount], [t('metric.errors'), errors]] : [[t('metric.wpm'), shown.wpm], [t('metric.accuracy'), `${shown.accuracy}%`], [t('metric.time'), formatTime(totalTime)], [t('result.unfixed'), shown.errors]];
    const met = mode === 'word' || shown.accuracy >= 90;
    const goal = early ? t('result.partial', { p:reached }) : t(mode === 'word' ? 'result.wordDone' : met ? 'result.goalMet' : 'result.goalMiss');
    const compare = [
      ...(early ? [] : multi ? [t('result.session', { n:texts })] : [previous ? t('result.prev', { wpm:previous.previous, delta:`${previous.delta >= 0 ? '+' : ''}${previous.delta}` }) : t('result.noPrev'), t('result.best', { wpm:best })]),
      ...(!bestStored || !historyStored ? [t('result.storageFail')] : []),
      ...(!progressStored ? [t(early ? 'result.progressSaveFail' : 'result.progressClearFail')] : []),
      ...(!notebookStored ? [t('result.notebookStorageFail')] : []),
    ].join(' · ');
    const onward = mode === 'article' ? articleContinuation() : null, nextLabel = mode === 'word' ? t('result.toArticle') : onward.kind === 'story' ? t('session.next', { title:onward.title }) : t({ lesson:'result.nextLesson', book:'result.bookDone' }[onward.kind] || 'result.nextPassage');
    // One thing to go on with; what else there is are signs beside it, and the words wait further down.
    const sign = (id, name, label) => `<button id="${id}" type="button" aria-label="${escapeHtml(label)}">${picture(name)}</button>`;
    const buttons = early ? [
      `<button class="btn primary" id="resume-early" type="button">${escapeHtml(t('result.resume'))}<kbd>Enter</kbd></button>`,
      sign('again-article', 'again', t('action.restart')),
      mode === 'article' ? sign('next-action', 'next', nextLabel) : '',
    ] : [
      `<button class="btn primary" id="next-action" type="button">${escapeHtml(nextLabel)}<kbd>Enter</kbd></button>`,
      sign(mode === 'word' ? 'replay-word' : 'again-article', 'again', t(mode === 'word' ? 'result.againWords' : 'result.again')),
    ];
    const retryButton = missed.size ? `<button class="btn" id="retry-errors" type="button">${escapeHtml(t('result.retry', { n:missed.size }))}</button>` : '';
    const lampButton = night.size() > 2 ? `<button class="btn" id="night-round" type="button">${escapeHtml(t('night.start', { n:night.size() }))}</button>` : '';
    const pick = word => `<button type="button" class="pick-chip" data-pick="${escapeHtml(word)}">${escapeHtml(word)}</button>`;
    // Every English word in the finished passage can be tapped to add or remove it.
    const tokens = practicedText.split(/([A-Za-z]+(?:['’][A-Za-z]+)*)/).map((part, index) => index % 2 ? `<button type="button" class="pick" tabindex="${index === 1 ? 0 : -1}" aria-pressed="false" data-pick="${escapeHtml(part.toLowerCase().replace('’', "'"))}">${escapeHtml(part)}</button>` : richText(part, articleFormulas)).join('');
    const rounds = retryButton || lampButton ? `<div class="result-rounds">${retryButton}${lampButton}</div>` : '';
    const slipped = [...missed].filter(word => mode !== 'article' || !smallWords.has(word)), keep = worth.filter(word => wordMeaning(word)).slice(0, 3);
    const worthy = keep.length ? `<div class="mistyped worthy"><span>${escapeHtml(t('result.worth'))}</span>${keep.map(word => `<button type="button" class="pick-chip" data-pick="${escapeHtml(word)}">${escapeHtml(word)} <small>${escapeHtml(wordMeaning(word))}</small></button>`).join('')}</div>` : '';
    const mistyped = slipped.length ? `<div class="mistyped"><span>${escapeHtml(t('result.mistyped'))}</span>${slipped.map(mode === 'article' ? pick : word => `<b>${escapeHtml(word)}</b>`).join('')}</div>` : '';
    const review = mode === 'article' ? `<section class="review-words" id="result-words" style="--i:4">${rounds}<div class="review-head"><h2>${escapeHtml(t('result.pickTitle'))}</h2><span class="count" id="pick-count"></span></div><p>${escapeHtml(t('result.pickHelp'))} ${escapeHtml(t('result.keyboardHelp'))}</p>${worthy}${mistyped}<p class="review-text" id="review-text">${tokens}</p><button type="button" class="btn primary float-add" id="save-selected-words" hidden>${escapeHtml(t('result.pickAdd'))}</button><p id="selection-message" class="message" role="status"></p></section>` : rounds ? `<section class="review-words" id="result-words" style="--i:4">${mistyped}${rounds}</section>` : '';
    const down = review ? `<button type="button" class="result-down" id="result-down"><span aria-hidden="true">▼</span> ${escapeHtml(missed.size ? `${t('result.mistyped')} ${missed.size}` : t(mode === 'article' ? 'result.pickTitle' : 'nav.notebook'))}</button>` : '';
    result.innerHTML = `<div class="result-first${mode === 'article' ? ' read' : ''}"><div class="result-head" style="--i:0"><h2 class="result-title">${escapeHtml(t(early ? 'result.stopped' : 'result.title'))}</h2><span class="result-goal${met && !early ? ' met' : ''}">${escapeHtml(goal)}</span></div>${meeting.length ? '<section class="meet" id="result-meet" hidden></section>' : ''}<div class="stats" style="--i:1">${stats.map(([label, value], index) => `<div><strong${index === 0 ? ' class="headline" id="result-wpm"' : ''}>${value}</strong><span>${escapeHtml(label)}</span></div>`).join('')}</div>${last ? `<p class="result-last" style="--i:2"><span class="sr-only">${escapeHtml(t('meaning.last'))}</span><q lang="en">${richText(last.text, articleFormulas)}</q><span>${richText(last.translation, articleFormulas)}</span></p>` : ''}<p class="result-comparison" style="--i:2">${escapeHtml(compare)}</p><div class="result-actions" style="--i:3">${buttons[0]}<span class="signs">${buttons.slice(1).join('')}</span></div>${down}</div>${review}`;
    if (onward?.check && !early) bridge.offerAfter(result.querySelector?.('.result-actions'));
    $('result-down')?.addEventListener('click', () => $('result-words')?.scrollIntoView({ block:'start', behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    $('progress').textContent = t(early ? 'result.stopped' : 'progress.done');
    const forward = () => { if (!saveProgress()) return; if (mode === 'word') setMode('article'); else continueArticle(); };
    resultKeys = early ? { next:resumeEarly, again:restart } : { next:forward, again:restart };
    $('night-round')?.addEventListener('click', () => night.round(null, () => { markPicked(); result.focus?.({ preventScroll:true }); }));
    $('next-action')?.addEventListener('click', forward);
    $('resume-early')?.addEventListener('click', resumeEarly);
    $('replay-word')?.addEventListener('click', restart);
    $('again-article')?.addEventListener('click', restart);
    $('retry-errors')?.addEventListener('click', () => {
      if (!canResumeNotebook() || !saveProgress()) return;
      const chosen = [...missed].map(word => lesson().words.find(entry => entry[0] === word) || [word, '', '', '']);
      const scope = `retry:${passageId(JSON.stringify(chosen.map(entry => entry[0])))}`;
      leaveForWords(); mode = 'word'; loadPractice(true, chosen, null, null, scope); globalThis.scrollTo?.(0, 0);
      if (paused) resumePractice(); else $('typing')?.focus();
    });
    $('save-selected-words')?.addEventListener('click', function saveSelected() {
      const selection = globalThis.getSelection?.(), reviewText = $('review-text'), message = $('selection-message');
      if (!selection || !reviewText?.contains(selection.anchorNode) || !reviewText.contains(selection.focusNode)) { message.textContent = t('result.pickNone'); return; }
      const words = selectedArticleWords(articleText, selection.toString());
      if (!words.length) { message.textContent = t('result.pickNone'); return; }
      const item = lesson(), additions = words.filter(word => !notebook.some(entry => entry.word === word));
      if (!additions.length) { message.textContent = t('result.pickExists'); return; }
      const newLessonWords = additions.filter(word => !item.words.some(entry => entry[0].toLowerCase() === word));
      const range = selection.getRangeAt?.(0);
      if (newLessonWords.length && !prepareWordListChange(() => { selection.removeAllRanges(); selection.addRange(range); saveSelected(); })) return;
      newLessonWords.forEach(word => item.words.push([word, '', '', '']));
      $('word-mode').disabled = false;
      const lessonSaved = persistWords(item);
      const notebookSaved = noteWords({ add:additions });
      if (notebook.length && hintKey?.[0] === 'notebook.emptyResume') setHint(null);
      message.textContent = lessonSaved && notebookSaved ? t('result.pickAdded', { n:additions.length }) : t('result.pickStorage');
      additions.forEach(word => translateWord(item, word, language.value));
      selection.removeAllRanges?.(); $('save-selected-words').hidden = true;
      markPicked(additions);
    });
    void meetAtEnd(meeting);
    markPicked();
    countUp($('result-wpm'), mode === 'word' ? wordWpm : shown.wpm);
  };
  paintResult();
  setHint(null);
  if (!early) atmosphere.finished();
  $('typing')?.blur?.(); result.tabIndex = -1; result.focus?.({ preventScroll:true });
  // The result opens at the top of the practice area, above the sticky row.
  globalThis.scrollTo?.({ top:0, behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// What Enter does after an article: the next passage or section, otherwise the next lesson.
function articleContinuation() {
  const item = lesson(), sectionValue = $('section-mode').value || 'all';
  const section = item.sections && sectionValue !== 'all' ? item.sections[Number(sectionValue)] : null;
  // The practice text is keyboard-normalized; compare and advance against the
  // same representation or typographic punctuation makes a full text look partial.
  const source = typeable(section?.text || item.text);
  const parts = passageParts(source);
  // A passage read on to the end of its section has finished the section; a
  // single paragraph continues with the next one until the section ends.
  const lastPart = articlePassageIndex === parts.length - 1 || parts.indexOf(articleText.trim()) === parts.length - 1;
  if (activeSettings?.passage !== 'from' && articleText.trim() !== source.trim() && (!lastPart || item.notebook)) return { kind:'passage', run:() => { const next = nextPassageSelection(source, articleText, articlePassageIndex); $('passage-mode').value = 'random'; loadPractice(true, null, next.text, next.index); } };
  if (section && Number(sectionValue) + 1 < item.sections.length) return { kind:'passage', run:() => { $('section-mode').value = String(Number(sectionValue) + 1); $('passage-mode').value = 'full'; pickerPage = 0; loadPractice(); } };
  const story = !item.custom && !item.notebook && STORIES.includes(item.id) && nextStory(item); if (story) return story;
  const step = bridge.has(item.publicId) && bridge.next(); if (step && step.id !== item.publicId) return { kind:'story', title:step.title, run:() => readFirst(step.id) };
  if (!item.notebook) return { kind:'book', run:() => { lessonPreview?.open(Number(lessonSelect.value), false); } };
  return { kind:'lesson', run:() => { lessonSelect.value = String((Number(lessonSelect.value) + 1) % lessons.length); if (item.notebook && !notebook.length) syncNotebookLesson(); updateSections(); pickerPage = 0; loadPractice(); } };
}
// A book reads on through its sections; anything else shows its result.
function completeArticle() {
  const next = readingTracked && !lesson().notebook ? articleContinuation() : null;
  finish(false, next?.kind === 'passage' ? next : null);
}
function notePractice(words) {
  if (!notebook.length) return true;
  const practiced = new Set(words.map(word => word.toLowerCase()).filter(word => !creditedWords.has(word)));
  const missed = new Set([...wrongWords].map(word => word.toLowerCase()).filter(word => !creditedMistakes.has(word)));
  if (!notebook.some(entry => practiced.has(entry.word) || missed.has(entry.word))) return true;
  const updated = recordPractice(notebook, practiced, missed, Date.now(), creditedMistakes);
  if (saveNotebook(storage, updated)) {
    notebook = updated;
    for (const entry of notebook) {
      if (practiced.has(entry.word)) creditedWords.add(entry.word);
      if (missed.has(entry.word)) creditedMistakes.add(entry.word);
    }
    return true;
  }
  return false;
}
// News that comes together is shown together, each on its own line: a finished chapter can also bring a present.
function announce(text, time = 2600) {
  const toast = $('session-toast'); if (!toast) return;
  const said = toast.hidden === false ? toast.textContent : ''; toast.textContent = !said ? text : said.split('\n').includes(text) ? said : `${said}\n${text}`; toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; toast.textContent = ''; }, time);
}
function finishEarly() {
  if (finished || !$('typing')) return;
  finish(true);
}
function canResumeNotebook() {
  if (lesson()?.notebook && !notebook.length) { setHint('notebook.emptyResume'); return false; }
  return true;
}
function resumeEarly() {
  if (!canResumeNotebook()) return;
  finished = false; paintResult = null; resultKeys = null; result.hidden = true; exercise.hidden = false;
  paused = false;
  updatePause(); setHint(baseHint());
  if (mode === 'article') paintArticle(); else paintWord();
  // Nothing was translated while the result was shown.
  if (mode === 'article' && translatable(lesson()) && !sentenceTranslations?.every(Boolean)) prepareTranslation();
  globalThis.scrollTo?.(0, 0); $('typing')?.focus();
}
function continueArticle() {
  const next = articleContinuation();
  next.run();
  if (next.kind === 'book') return;
  if (paused) resumePractice(); else $('typing')?.focus();
}
function markPicked(popped = []) {
  const visible = new Set(articleWords(articleText));
  const picked = new Set(notebook.map(entry => entry.word).filter(word => visible.has(word)));
  for (const node of result.querySelectorAll?.('[data-pick]') || []) {
    node.classList.toggle('picked', picked.has(node.dataset.pick));
    node.setAttribute?.('aria-pressed', String(picked.has(node.dataset.pick)));
    if (popped.includes(node.dataset.pick)) { node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop'); }
  }
  const count = $('pick-count');
  if (count) { count.textContent = String(picked.size); if (popped.length) { count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); } }
  renderPicker(); renderVocabulary();
}
function togglePick(word) {
  const item = lesson(), message = $('selection-message'), had = notebook.some(entry => entry.word === word);
  if (had && !sure(t('notebook.removeConfirm', {word}), () => togglePick(word), t('ask.remove'))) return;
  const addLessonWord = !had && !item.words.some(entry => entry[0].toLowerCase() === word);
  if (addLessonWord && !prepareWordListChange(() => togglePick(word))) return;
  if (addLessonWord) item.words.push([word, '', '', '']);
  const ok = persistWords(item);
  const notebookSaved = noteWords(had ? { remove:[word] } : { add:[word] });
  if (notebook.length && hintKey?.[0] === 'notebook.emptyResume') setHint(null);
  $('word-mode').disabled = item.notebook ? !notebook.length : !item.words.length;
  if (message) message.textContent = !ok || !notebookSaved ? t('result.pickStorage') : had ? t('result.pickRemoved', { word }) : t('result.pickAdded', { n:1 });
  if (!had) translateWord(item, word, language.value);
  markPicked(had ? [] : [word]);
}
function countUp(node, target) {
  if (!node || !globalThis.requestAnimationFrame || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !(target > 0)) return;
  const begin = performance.now(), decimals = Number.isInteger(target) ? 0 : 1;
  const step = now => { const k = Math.min(1, (now - begin) / 700), eased = 1 - (1 - k) ** 3; node.textContent = (target * eased).toFixed(decimals); if (k < 1) globalThis.requestAnimationFrame(step); else node.textContent = String(target); };
  globalThis.requestAnimationFrame(step);
}
result.addEventListener('click', event => {
  const word = event.target.dataset?.pick;
  if (word && finished && !globalThis.getSelection?.()?.toString().trim()) togglePick(word);
});
result.addEventListener('keydown', event => {
  if (!event.target.matches?.('#review-text .pick')) return;
  const buttons = [...result.querySelectorAll('#review-text .pick')];
  const next = nextWordFocus(buttons.indexOf(event.target), buttons.length, event.key);
  if (next === null) return;
  event.preventDefault();
  buttons.forEach((button, i) => { button.tabIndex = i === next ? 0 : -1; });
  buttons[next].focus();
});
// A drag selection in the finished article offers a floating "add" button beside it.
globalThis.document?.addEventListener?.('selectionchange', () => {
  const button = $('save-selected-words'), review = $('review-text');
  if (!finished || !button || !review) return;
  const selection = globalThis.getSelection?.();
  const inside = selection && !selection.isCollapsed && review.contains(selection.anchorNode) && review.contains(selection.focusNode);
  const words = inside ? selectedArticleWords(articleText, selection.toString()) : [];
  button.hidden = !words.length;
  if (!words.length) return;
  button.textContent = t('result.pickAddN', { n:words.length });
  const box = selection.getRangeAt(0).getBoundingClientRect(), frame = (button.offsetParent || result).getBoundingClientRect();
  button.style.left = `${Math.max(0, Math.min(box.left - frame.left + box.width / 2 - 60, frame.width - 140))}px`;
  button.style.top = `${box.top - frame.top - 46}px`;
});
$('word-mode').addEventListener('click', () => { closeMenu(); setMode('word'); });
$('article-mode').addEventListener('click', () => { closeMenu(); setMode('article'); });
let saveTranslation = null;
function openTranslationEditor(original, value, save) {
  const dialog = $('translation-dialog');
  if (!dialog?.showModal) return;
  saveTranslation = save;
  $('translation-original').textContent = original;
  $('translation-input').value = value;
  $('translation-error').textContent = '';
  holdClock();
  dialog.showModal(); $('translation-input').focus();
}
$('translation-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const value = $('translation-input').value.trim();
  if (!value) { $('translation-error').textContent = t('translation.empty'); $('translation-input').focus(); return; }
  $('translation-dialog').close();
  saveTranslation?.(value); saveTranslation = null;
});
$('figure-close')?.addEventListener('click', () => $('figure-dialog').close());
// A click on the dark area around the figure closes it too.
$('figure-dialog')?.addEventListener('click', event => { if (event.target === $('figure-dialog')) $('figure-dialog').close(); });
$('figure-dialog')?.addEventListener('close', () => { if (currentView === 'practice' && !finished && !paused) $('typing')?.focus({ preventScroll:true }); });
$('translation-cancel')?.addEventListener('click', () => { $('translation-dialog').close(); saveTranslation = null; });
exercise.addEventListener('click', event => {
  if (event.target.id !== 'edit-translation' || finished) return;
  if (mode === 'article') {
    const position = sentenceAt(articleSentences, input.length).index, sentence = articleSentences[position]?.trim();
    if (!sentence) return;
    openTranslationEditor(sentence, sentenceTranslations?.[position] || translationService.get(sentence, language.value) || '', value => {
      const ok = translationService.set(sentence, language.value, value);
      sentenceTranslations = articleSentences.map((s, i) => i === position ? value : (sentenceTranslations?.[i] || translationService.get(s.trim(), language.value)));
      veil.show(position); paintArticle(); setHint(ok ? 'translation.saved' : 'result.pickStorage');
    });
    return;
  }
  const entry = currentWords()?.[wordIndex];
  if (entry) editWordTranslation(entry[0], entry[languageIndex()] || '');
});
$('restart').addEventListener('click', () => { closeMenu(); restart(); });
$('finish-now')?.addEventListener('click', () => { closeMenu(); finishEarly(); });
function resumePractice() {
  paused = false;
  setHint(baseHint()); updatePause(); $('typing')?.focus();
}
$('pause')?.addEventListener('click', () => {
  if (finished) return;
  if (!paused) atmosphere.hush();
  // Pausing counts the typing so far for today before the progress (which remembers what was counted) is saved.
  if (!paused) { elapsedBase = elapsed(); started = null; clearInterval(timer); timer = null; paused = true; logActivity(); if (saveProgress()) setHint('hint.paused'); }
  else { resumePractice(); return; }
  updatePause();
});
lessonSelect.addEventListener('change', () => {
  if (!saveProgress()) { lessonSelect.value = String(lessons.findIndex(item => item.id === activeSettings.id)); return; }
  if (activeSettings?.id === 'notebook' && !notebook.length && !lesson().notebook) syncNotebookLesson();
  updateSections(); if (lesson().custom) mode = 'article'; pickerPage = 0; loadPractice(true, null, null, mode === 'article' ? restoreArticleScope(lesson()) : null);
});
language.addEventListener('change', () => {
  try { storage?.setItem('lingtype-language', language.value); } catch { /* the choice lasts for this visit */ }
  applyStatic(globalThis.document, language.value); tables.repaint();
  const section = $('section-mode').value; updateSections(); $('section-mode').value = section;
  // News of a translation into another language says nothing about this one.
  if (preparing && preparing.code !== language.value) { unprepared = preparing; preparing = null; ++prefetchRun; if ($('translation-progress')) $('translation-progress').hidden = true; }
  syncNotebookLesson(); renderNotebook(); renderHistory(); renderMyShelf(); updatePause(); updateMetrics();
  if (lessonPreview?.isOpen()) lessonPreview.render();
  if (currentView === 'public' && $('public-detail')?.hidden) loadPublicBooks();
  atmosphere.friends(); margin.words(); home.words();
  if (finished) { paintResult?.(); if (hintKey) setHint(...hintKey); return; }
  if (meet.open) { meet.close(); void meetBetween(between); }
  ++translationRun; sentenceTranslations = passageWithEdits(lesson());
  if (unprepared?.lessonId === lesson().id && unprepared.code === language.value) prepareFullTranslation(unprepared.sentences, unprepared.code, unprepared.lessonId);
  render(); updatePause(); if (paused) setHint('hint.paused');
  if (mode === 'article' && translatable(lesson()) && !sentenceTranslations) prepareTranslation();
  else if (mode === 'word' && (translatable(lesson()) || retryWords)) translateWord(lesson(), currentWords()[wordIndex][0], language.value);
});
$('passage-mode').addEventListener('change', () => { if (!saveProgress()) { $('passage-mode').value = activeSettings.passage; return; } loadPractice(); });
function selectPassageIndex(index) {
  const section = lesson().sections && activeSettings.section !== 'all' ? lesson().sections[Number(activeSettings.section)] : null;
  const count = passageParts(typeable(section?.text || lesson().text)).length;
  if (!Number.isInteger(index) || index < 0 || index >= count || !saveProgress()) { renderPassageChoices(); return; }
  loadPractice(true, null, null, index);
}
$('passage-choice')?.addEventListener('change', event => { if (event.target.value !== '') selectPassageIndex(Number(event.target.value)); });
$('passage-prev')?.addEventListener('click', () => { passageChoicePage--; renderPassageChoices(); });
$('passage-next')?.addEventListener('click', () => { passageChoicePage++; renderPassageChoices(); });
$('passage-saved-only')?.addEventListener('change', event => { passageOnlySaved = event.target.checked; passageChoicePage = 0; renderPassageChoices(); });
$('passage-go')?.addEventListener('click', () => selectPassageIndex(Number($('passage-number').value) - 1));
$('section-mode').addEventListener('change', () => { if (!saveProgress()) { $('section-mode').value = activeSettings.section; return; } pickerPage = 0; loadPractice(); });
globalThis.addEventListener?.('pagehide', saveProgress);
// On mobile a backgrounded tab can be suspended or killed before pagehide or
// the debounced save runs. Persist immediately and stop counting background time.
globalThis.document?.addEventListener?.('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  holdClock();
  saveProgress();
});
globalThis.addEventListener?.('resize', () => { if (mode === 'article' && !finished) placeCaret(); });
globalThis.visualViewport?.addEventListener('resize', () => {
  if (mode === 'article' && !finished && document.activeElement === $('typing')) keepCaretInView();
});
// Any printable key brings focus back to the typing card, unless another text field is in use.
globalThis.document?.addEventListener?.('keydown', event => {
  // A key pressed in a dialog, and Escape above all, is for that dialog and not for what lies behind it. While an input
  // method is composing, keys are its own: Escape drops the letters in progress. Safari tells that only by the code 229.
  if (globalThis.document.querySelector?.('dialog[open]') || event.isComposing || event.keyCode === 229) return;
  // Whoever walks off by the arrows lets go of the thing they stood at, or the next Enter would still be for it.
  if (currentView === 'world' && event.defaultPrevented && /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(event.code)) $('world-things')?.querySelector?.(':focus')?.blur();
  if ($('lesson-chooser') && !$('lesson-chooser').hidden && event.key !== 'Escape') return;
  if (event.key === 'Escape' && ['more-menu', 'mood-menu', 'book-menu'].some(id => $(id)?.open)) { event.preventDefault(); closeMenu(); if (!finished && !paused) $('typing')?.focus({ preventScroll:true }); return; }
  // Outside the text, Escape closes the page over the world.
  if (event.key === 'Escape' && !event.repeat && !atmosphere.reading() && (currentView !== 'world' || home.deep())) { event.preventDefault(); $('nav-world')?.click(); return; }
  if (event.key === 'Escape' && currentView === 'practice' && !finished && $('typing')) {
    event.preventDefault();
    // Nothing typed yet is nothing to show a result for. Between two words the field is empty as well.
    if (!input.length && !wordIndex && !errors && !session.pieces && started === null) goWorld(); else finishEarly(); return;
  }
  // From the result the next step back is the world.
  if (event.key === 'Escape' && !event.repeat && finished && currentView === 'practice') { event.preventDefault(); goWorld(); return; }
  // The space or Enter after the last sentence, pressed out of habit, comes when the result is already there. It neither scrolls it away nor goes on.
  if (finished && currentView === 'practice' && [' ', 'Enter'].includes(event.key) && resultKeys && resultKeys.next !== resumeEarly && globalThis.document.activeElement === result && performance.now() - lastKeyAt < 600) { event.preventDefault(); return; }
  if (finished && currentView === 'practice' && event.key === 'Enter' && resultKeys && !globalThis.document.activeElement?.matches?.('input,textarea,select,button,summary,a,[contenteditable]')) {
    event.preventDefault(); (event.shiftKey ? resultKeys.again : resultKeys.next)(); return;
  }
  const field = $('typing');
  if (!field || finished || currentView !== 'practice' || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 && (event.key !== 'Enter' || event.repeat)) return;
  const active = globalThis.document.activeElement;
  if (active === field || active?.matches?.('input:not([type=range]),textarea,select,[contenteditable]')) return;
  // Space is the native activation key for focused buttons and disclosures.
  // Do not redirect it into the exercise while a keyboard user operates them.
  if ((event.key === ' ' || event.key === 'Enter') && active?.matches?.('button,summary,a,[role="button"],[role="link"]')) return;
  if (event.key === 'Enter') event.preventDefault();
  closeMenu();
  if (paused) resumePractice(); else field.focus();
});
function renderHistory() {
  const board = $('board'); if (!board) return;
  const locale = dateLocale[language.value], record = readActivity(storage), items = readHistory(storage), companion = readCompanion(storage);
  const history = items.map(item => `<li><i aria-hidden="true"></i><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml([new Date(item.date).toLocaleDateString(locale), t(item.mode === 'word' ? 'mode.word' : 'mode.article'), formatTime(Number(item.elapsed) || 0)].join(' · '))}</small></div><span class="log-score">${Number(item.wpm) || 0}<small> WPM</small></span><span class="log-score">${item.mode === 'article' ? `${Number(item.accuracy) || 0}%` : escapeHtml(t('history.errors', { n:Number(item.errors) || 0 }))}</span></li>`).join('');
  board.innerHTML = boardHtml({ t, number:value => value.toLocaleString(locale), name:readerName(), chars:companion.chars, bestStreak:longestStreak(record), summary:activitySummary(record), goal:companion.goal,
    known:notebook.filter(entry => entry.recalled).length, words:notebook.length, quests:questsHtml(), signatures:signaturesHtml({ signed:readSigned(storage), face:faceHtml, t, index:Math.max(0, ['zh', 'ja', 'ko'].indexOf(language.value)) }), history, day:activityTip, minutes:activityMinutes });
}
const activityMinutes = ms => ms > 0 && ms < 60000 ? '<1' : String(Math.round(ms / 60000));
function activityTip(day) {
  const [y, m, d] = day.date.split('-').map(Number), date = new Intl.DateTimeFormat(dateLocale[language.value], { month:'numeric', day:'numeric', weekday:'short' }).format(new Date(y, m - 1, d));
  return `${date} ${day.ms ? t('activity.tip', { minutes:activityMinutes(day.ms), wpm:day.wpm === null ? '—' : Math.round(day.wpm), runs:day.runs }) : t('activity.tipNone')}`;
}
function editWordTranslation(word, previous) {
  openTranslationEditor(word, previous, text => {
  const index = languageIndex();
  let ok = true;
  for (const item of lessons) {
    if (item.notebook) continue;
    const entry = item.words?.find(row => row[0].toLowerCase() === word.toLowerCase());
    if (entry) { entry[index] = text; ok = persistWords(item) && ok; }
  }
  if (retryWords) for (const entry of retryWords) if (entry[0].toLowerCase() === word.toLowerCase()) entry[index] = text;
  notebook = updateWordTranslation(notebook, word.toLowerCase(), language.value, text);
  ok = saveNotebook(storage, notebook) && ok;
  syncNotebookLesson(); renderNotebook(); renderVocabulary();
  if (!finished && mode === 'word' && currentWords()?.[wordIndex]?.[0].toLowerCase() === word.toLowerCase()) {
    const translation = exercise.querySelector('.translation'); if (translation) translation.textContent = text;
    failedWordTranslations.delete(wordTranslationKey(lesson(), word, language.value));
    updateCurrentWordTranslationStatus(lesson(), word, language.value);
  }
  if (retryWords) scheduleProgress();
  if (currentView === 'notebook' && $('notebook-message')) $('notebook-message').textContent = t(ok ? 'translation.saved' : 'result.pickStorage');
  else setHint(ok ? 'translation.saved' : 'result.pickStorage');
  });
}
function renderNotebook() {
  margin.paintList();
  const list = $('notebook-list'); if (!list) return;
  const item = notebook.length ? lessons.find(entry => entry.notebook) : null;
  if ($('notebook-count')) $('notebook-count').textContent = notebook.length ? String(notebook.length) : '';
  // An empty notebook shows how to fill it, not buttons that cannot be used yet.
  if ($('notebook-actions')) $('notebook-actions').hidden = !notebook.length;
  if ($('notebook-review-note')) $('notebook-review-note').hidden = !notebook.length;
  if ($('notebook-words')) $('notebook-words').disabled = !notebook.length;
  if ($('notebook-sentences')) $('notebook-sentences').disabled = !notebook.some(entry => entry.sentences.length);
  if ($('notebook-due')) { const count = dueWords(notebook).length; $('notebook-due').disabled = !count; $('notebook-due').textContent = `${t('notebook.reviewDue')} (${count})`; }
  if ($('notebook-review-note')) {
    const next = nextReviewTime(notebook);
    const date = next ? new Intl.DateTimeFormat(dateLocale[language.value], {dateStyle:'medium', timeStyle:'short'}).format(new Date(next)) : '';
    $('notebook-review-note').textContent = [t('notebook.reviewHelp'), ...(date ? [t('notebook.reviewNext', {date})] : [])].join(' ');
  }
  const away = word => Boolean(notebook.find(entry => entry.word === word)?.known);
  const mark = (sentence, word) => escapeHtml(sentence).replace(new RegExp(`(^|[^A-Za-z&#;])(${escapeHtml(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![A-Za-z])`, 'gi'), '$1<mark>$2</mark>');
  list.innerHTML = item ? [...new Set([...item.words.map(([word]) => word), ...notebook.map(entry => entry.word)])].filter(word => notebook.some(note => note.word === word)).sort((a, b) => away(a) - away(b)).map(word => {
    const entry = notebook.find(note => note.word === word), example = entry.sentences.at(-1);
    const meta = [example?.source ? t('notebook.from', { title:example.source }) : '', t('notebook.stats', { p:entry.practiced, m:entry.missed })].filter(Boolean).join(' · ');
    const next = nextReviewTime([entry]), due = !entry.known && next === null;
    const review = entry.known ? t('notebook.away') : due ? t('notebook.dueNow') : t('notebook.dueOn', {date:new Intl.DateTimeFormat(dateLocale[language.value], {dateStyle:'medium', timeStyle:'short'}).format(new Date(next))});
    return `<li><div class="note-word"><strong>${escapeHtml(word)}</strong><button type="button" class="hear needs-voice" data-hear-word="${escapeHtml(word)}" aria-label="${escapeHtml(t('hear.word', { word }))}" title="${escapeHtml(t('hear.word', { word }))}">${picture('hear')}</button><span>${escapeHtml(entry.translations[language.value] || '—')}</span><button type="button" class="btn-quiet" data-edit-note="${escapeHtml(word)}" aria-label="${escapeHtml(t('notebook.edit', { word }))}">${escapeHtml(t('translation.edit'))}</button></div><div class="note-body">${example ? `<p class="note-sentence">${mark(example.text, word)}</p>` : ''}<span class="note-meta">${escapeHtml(meta)}</span><span class="note-review" data-review-word="${escapeHtml(word)}" data-review-state="${entry.known ? 'known' : due ? 'due' : 'scheduled'}">${escapeHtml(review)}</span> <button type="button" class="note-known" data-known-note="${escapeHtml(word)}">${escapeHtml(t(entry.known ? 'notebook.back' : 'notebook.known'))}</button></div><button type="button" class="btn-quiet note-remove" data-remove-note="${escapeHtml(word)}" aria-label="${escapeHtml(t('notebook.remove', { word }))}">×</button></li>`;
  }).join('') : `<li class="notebook-empty"><strong>${escapeHtml(t('notebook.empty'))}</strong><span>${escapeHtml(t('notebook.emptyNote'))}</span><button type="button" class="btn primary" data-go-read>${escapeHtml(t('board.go'))}</button></li>`;
  if (item) fillWordTranslations(item);
}
let removedNotebookEntry = null;
$('notebook-list')?.addEventListener('click', function act(event) {
  const said = event.target.closest?.('[data-hear-word]')?.dataset.hearWord; if (said) { atmosphere.hear(said, .8); return; }
  if (event.target.closest?.('[data-go-read]')) { readOn(); return; }
  const knownNote = event.target.dataset?.knownNote;
  if (knownNote) { notebook = setKnown(notebook, knownNote, !notebook.find(entry => entry.word === knownNote)?.known); storeNotebook(); [...$('notebook-list').querySelectorAll('[data-known-note]')].find(node => node.dataset.knownNote === knownNote)?.focus({ preventScroll:true }); return; }
  const edit = event.target.dataset?.editNote;
  if (edit) { editWordTranslation(edit, notebook.find(entry => entry.word === edit)?.translations?.[language.value] || ''); return; }
  const word = event.target.dataset?.removeNote;
  if (!word) return;
  if (!sure(t('notebook.removeConfirm', {word}), () => act(event), t('ask.remove'))) return;
  const hadFocus = document.activeElement === event.target;
  const entry = notebook.find(note => note.word === word), next = removeWord(notebook, word);
  if (!entry) return;
  const wasActiveNotebook = activeSettings?.id === 'notebook' && lesson()?.notebook;
  if (wasActiveNotebook && !saveProgress()) { if ($('notebook-message')) $('notebook-message').textContent = t('result.pickStorage'); return; }
  if (!saveNotebook(storage, next)) { if ($('notebook-message')) $('notebook-message').textContent = t('result.pickStorage'); return; }
  notebook = next; removedNotebookEntry = entry;
  syncNotebookLesson(); renderNotebook();
  if (wasActiveNotebook && !notebook.length) { mode = 'article'; updateSections(); loadPractice(); }
  if ($('notebook-message')) $('notebook-message').textContent = t('notebook.removed', {word});
  if ($('notebook-undo')) $('notebook-undo').hidden = false;
  if (hadFocus) $('notebook-undo')?.focus({ preventScroll:true });
});
$('notebook-undo')?.addEventListener('click', () => {
  const entry = removedNotebookEntry;
  if (!entry) return;
  const hadFocus = document.activeElement === $('notebook-undo');
  if (notebook.some(note => note.word === entry.word)) {
    removedNotebookEntry = null; $('notebook-undo').hidden = true;
    if ($('notebook-message')) $('notebook-message').textContent = t('notebook.undoExists');
    if (hadFocus) $('notebook-words')?.focus({ preventScroll:true });
    return;
  }
  const next = [...notebook, entry];
  if (!saveNotebook(storage, next)) { if ($('notebook-message')) $('notebook-message').textContent = t('result.pickStorage'); return; }
  notebook = next; removedNotebookEntry = null;
  syncNotebookLesson(); renderNotebook();
  $('notebook-undo').hidden = true;
  if ($('notebook-message')) $('notebook-message').textContent = t('notebook.restored', {word:entry.word});
  if (hadFocus) [...$('notebook-list').querySelectorAll('[data-remove-note]')].find(button => button.dataset.removeNote === entry.word)?.focus({ preventScroll:true });
});
// Practise the notebook: its words, or the sentences they came from.
function practiceNotebook(practiceMode, onlyDue = false) {
  if (!notebook.length || !saveProgress()) return;
  // Review counts can change at the end of a practice. Rebuild the derived
  // lesson before starting another run so the most-missed words move first.
  syncNotebookLesson();
  const index = lessons.findIndex(item => item.notebook);
  if (index < 0) return;
  const selected = onlyDue ? new Set(dueWords(notebook).map(entry => entry.word)) : null;
  const reviewWords = selected ? lessons[index].words.filter(word => selected.has(word[0])) : null;
  if (selected && !reviewWords.length) { renderNotebook(); return; }
  const scope = reviewWords && practiceMode === 'word' ? `due:${passageId(JSON.stringify(reviewWords.map(entry => entry[0])))}` : null;
  lessonSelect.value = String(index); updateSections(); pickerPage = 0; mode = practiceMode; loadPractice(true, reviewWords, null, null, scope);
  lessonPreview?.close();
  showView('practice'); currentView = 'practice'; trail.to('practice');
  if (paused) resumePractice(); else $('typing')?.focus();
}
$('notebook-words')?.addEventListener('click', () => practiceNotebook('word'));
$('notebook-sentences')?.addEventListener('click', () => practiceNotebook('article'));
// The cards of a review, in a window of their own. True when they were left before the end.
function meetFirst(questions, more) {
  const dialog = $('meet-dialog');
  return new Promise(resolve => {
    let gone = true; dialog.addEventListener('close', () => { meet.close(); resolve(gone); }, { once:true });
    dialog.showModal(); meet.start($('meet-review'), questions, { modal:true, more, speak:text => { $('meet-said').textContent = text; }, finished:left => { gone = Boolean(left); dialog.close(); } });
  });
}
// Words are reviewed from memory. Those without a meaning to ask by can only be typed.
async function reviewDue(button, message, closed) {
  const from = currentView, note = $(message); if (button.getAttribute?.('aria-busy') === 'true') return;
  button.setAttribute?.('aria-busy', 'true'); if (note) note.textContent = t('hint.translating');
  // A word never yet recognised is asked by its meaning first, and spelled from memory another day. One that no choices can be
  // found for is spelled at once.
  const due = dueWords(notebook), first = due.filter(toRecognise).slice(0, 12), here = () => currentView === from;
  const questions = $('meet-dialog')?.showModal ? await questionsFor(first.map(({ word, sentences }) => ({ word, sentence:sentences.findLast(item => wholeWordOffset(item.text, word) >= 0)?.text || word })), first.length) : [];
  const rest = due.filter(entry => !toRecognise(entry) || first.includes(entry) && !questions.some(one => one.word === entry.word));
  if (questions.length && here() && !document.querySelector('dialog[open]')) {
    button.removeAttribute?.('aria-busy'); if (note) note.textContent = ''; const gone = await meetFirst(questions, rest.length > 0); if (gone || !rest.length || !here()) { closed?.(); return; }
  }
  const asked = await night.review(rest, closed, here);
  button.removeAttribute?.('aria-busy'); if (note) note.textContent = '';
  // The reader may have gone to another page while the meanings came.
  if (!asked && currentView === from) practiceNotebook('word', true);
}
$('notebook-due')?.addEventListener('click', event => reviewDue(event.currentTarget, 'notebook-message', () => ($('notebook-due')?.disabled ? $('notebook-words') : $('notebook-due'))?.focus()));
// The short texts of the house, easiest first; whoever is new starts with them, and after the last comes a whole book.
const STORIES = ['coffee', 'meeting', 'library', 'morning', 'garden', 'journey', 'inner-voice'];
// A story that has been read is passed over, so the chair goes on to the next.
function firstStory() {
  const reading = readReading(storage);
  return STORIES.map(id => lessons.find(item => item.id === id)).find(item => item && nextUnread(item, reading[item.id]));
}
// A whole book from the library, for when the stories are read: the one a new reader is led to, or else one not finished yet.
// The shelf holds only what was last searched for, so the book found before is remembered.
let wholeBook = null;
function nextBook() {
  const reading = readReading(storage), left = readLeft(storage), open = book => { const own = lessons.find(item => item.publicId === book.id); return own ? nextUnread(own, reading[own.id]) : !left[book.id]; };
  // First the short books that lead on to it, as far as this reader has not passed them.
  // After those, the one with the fewest new words: not the most liked, which may be the hardest of all.
  const step = bridge.next(); if (step) return wholeBook = shelf.books.find(book => book.id === step.id) || step;
  return wholeBook = shelf.books.find(book => book.title === 'The Wonderful Wizard of Oz' && open(book)) || bridge.easiest(shelf.books.filter(book => !bridge.has(book.id) && open(book))) || (wholeBook && open(wholeBook) ? wholeBook : shelf.books.find(open)) || null;
}
// Where the chair leads a reader with no book open: a story, then a whole book, and without either the first story again.
const nextTale = () => firstStory() || nextBook() || lessons.find(item => item.id === STORIES[0]);
function nextStory(item) {
  const reading = readReading(storage), id = STORIES.slice(STORIES.indexOf(item.id) + 1).find(id => { const one = lessons.find(one => one.id === id); return one && nextUnread(one, reading[id]); });
  const next = lessons.find(one => one.id === id); if (next) return { kind:'story', title:next.title, run:() => { offer(next.id); if (continueReading(lessons.indexOf(next)) !== false) showReader(); } };
  const book = nextBook(); return book && { kind:'story', title:book.title, check:true, run:() => readFirst(book.id) };
}
// The chair in the house, and any seat taken elsewhere, is where a night of reading starts.
function readOn() {
  const taken = chosen === null ? -1 : lessons.findIndex(item => item.id === chosen), recent = taken >= 0 ? null : $('shelf-continue').querySelector('[data-continue]');
  if (taken < 0 && !recent) { const next = nextTale(), first = lessons.indexOf(next); if (next && first < 0) readFirst(next.id); else if (first < 0) $('nav-shelf').click(); else if (continueReading(first) !== false) showReader(); return; }
  if (recent) recent.click(); else if (continueReading(taken) !== false) showReader();
}
// A book taken along: it is in the reader's hands from now on, and the road is open.
// The first book is put on the shelf and opened at its first line at once.
async function onShelf(id) {
  const there = () => lessons.findIndex(item => item.publicId === id);
  if (there() < 0) { await openPublicBook(id); if (openBookId !== id || currentView !== 'public') return -1; $('add-public-book')?.click(); }
  return there();
}
async function readFirst(id) {
  const index = await onShelf(id); if (index < 0) return;
  lessonPreview?.close(); if (continueReading(index) !== false) showReader();
}
// The public book in hand and the page it is at, for reading it with others.
// The book in hand as it is shown: its cover, whose it is, and how far it has been read.
// Finding the next page of a long book takes a moment, and it is asked for with every news of the world.
let lastPlace = {};
function nextPlace(item) {
  const entry = readReading(storage)[item.id], read = JSON.stringify(entry) || '';
  if (lastPlace.item !== item || lastPlace.read !== read) { const next = nextUnread(item, entry); lastPlace = { item, read, place:next && chapterPlace(item, next.section, next.index) }; }
  return lastPlace.place;
}
function handCover() {
  const item = [chosen, recentBook].map(id => id && lessons.find(one => one.id === id)).find(Boolean) || nextTale(); if (!item) return null;
  const place = lessons.includes(item) && nextPlace(item);
  return { cover:lessons.includes(item) ? bookCover(item) : coverHtml(item), by:(item.authors || []).filter(Boolean).slice(0, 2).join(', '), at:place?.n || 0, of:place?.total || 0 };
}
function handBook() {
  const item = [chosen, activeSettings?.id, recentBook].map(id => id && lessons.find(one => one.id === id)).find(Boolean); if (!publicIdOf(item)) return null;
  const open = activeSettings?.id === item.id && readingTracked && mode === 'article' ? { section:activeSettings.section, index:readerPart() } : nextUnread(item, readReading(storage)[item.id]) || { section:readingSections(item)[0].value, index:0 };
  const whole = open.section === 'all' && item.sections?.length;
  return { id:item.publicId, spot:whole ? '0:0' : `${open.section}:${open.index}` };
}
// Someone asked the reader along: the same book, opened at the same page.
async function readTogether(invitation) {
  const [id, section, part] = invitation.split(':'), index = id.startsWith('story-') ? lessons.findIndex(item => item.id === id.slice(6)) : await onShelf(id); if (index < 0) return;
  readAside(index, section, Number(part));
}
function carriedFrom(item) {
  const place = nextPlace(item);
  return { bookId:sharedIdOf(item), at:place?.n || 0, of:place?.total || 0 };
}
// A sentence to read again, in its book; the reader's place there stays where it was.
function rereadHard(mark) {
  // Read at a table from a book that was on nobody's shelf here: it is put there first.
  if (mark.lesson.startsWith('public:') && !lessons.some(item => item.id === mark.lesson)) { const id = mark.lesson.slice(7); return void onShelf(id).then(index => { if (index >= 0) rereadHard({ ...mark, lesson:lessons[index].id }); }); }
  const index = lessons.findIndex(item => item.id === mark.lesson), at = index >= 0 && whereIs(lessons[index], mark); if (!at) return false;
  return readAside(index, at.section, at.index);
}
function readAside(index, section, part) {
  if (!saveProgress()) return false;
  const { id } = lessons[index], own = readReading(storage)[id]; offer(id); if (!startReading(index, section, part)) return false;
  if (own) { guestOf = { ...own, id }; noteCurrentReading(); } return true;
}
// The next part of the week's reading, from its first paragraph not read yet.
async function readWeek() {
  await margin.week.load(); const week = margin.week.now, part = week?.parts[margin.week.next() ?? 0]; if (!part) return;
  const index = await onShelf(week.bookId); if (index < 0) return;
  const read = readReading(storage)[lessons[index].id]?.read[part.section] || [], count = passageParts(readingSections(lessons[index]).find(one => one.value === part.section)?.source || '').length, last = part.until.section === part.section ? part.until.index ?? count - 1 : count - 1;
  let at = part.index; if (margin.week.next() !== null) while (read.includes(at)) at++; readAside(index, part.section, at <= last ? at : part.index);
}
function paintWeek() { const line = $('week-line'); if (line) { line.innerHTML = margin.week.line(); line.hidden = !line.innerHTML; } if (currentView === 'history') renderHistory(); }
$('week-line')?.addEventListener('click', event => { if (event.target.closest?.('[data-week]')) readWeek(); });
function takeAlong(index) {
  const item = lessons[index]; if (!item) return;
  chosen = packed = item.id; carried = carriedFrom(item);
  goWorld(); if (!home.away()) home.out(); else company.sync();
}
$('look-name')?.addEventListener('change', event => { try { storage?.setItem('lingtype-reader-name', event.target.value.trim().slice(0, 40)); } catch { notKept(); event.target.value = readerName(); } });
$('board')?.addEventListener('click', event => {
  const button = event.target.closest?.('[data-quest]'); if (!button) return;
  if (button.dataset.quest === 'week') readWeek(); else if (button.dataset.quest === 'light') reviewDue(button, 'board-message', () => { renderHistory(); $('board-quests').querySelector('button')?.focus(); });
  else $('nav-shelf').click();
});
function closeMenu() { for (const id of ['more-menu', 'mood-menu', 'book-menu']) if ($(id)) $(id).open = false; }
$('delete-lesson')?.addEventListener('click', () => { closeMenu(); deleteBook(lesson(), $('delete-lesson')); });
// Removes one of the reader's own books (not a sample) after asking; true once it is gone.
async function deleteBook(item, button) {
  if (!item || deletingLesson || restoringBackup || lessonEditSaving) return false;
  if (!item.custom || !await ask(t('confirm.delete', { title:item.title }), t('ask.delete'))) return false;
  // Something else may have begun while the question stood.
  if (deletingLesson || restoringBackup || lessonEditSaving || !lessons.includes(item)) return false;
  deletingLesson = true;
  if (button) button.disabled = true;
  try {
    await persistLessonRemoval(storage, lessons, item.id); if (chosen === item.id) chosen = null;
    const selectedId = lesson()?.id;
    lessons.splice(lessons.indexOf(item), 1);
    updateLessonOptions();
    const selected = lessons.findIndex(entry => entry.id === selectedId);
    lessonSelect.value = String(selected < 0 ? 0 : selected);
    if (item.publicId) leaveBook(storage, item.publicId, nextUnread(item, readReading(storage)[item.id]) ? 'left' : 'read');
    forgetReading(storage, item.id); margin.forget(item.id);
    clearLessonSnapshots(storage, item.id);
    if (selectedId === item.id) { updateSections(); mode = 'word'; loadPractice(); }
    if (item.figures?.some(figure => figure.kind === 'page')) { pdfPages.forget(item.id); await database?.remove(pdfKey(item.id)).catch(() => {}); }
    return true;
  } catch { tell(t('alert.deleteFail')); return false; }
  finally { deletingLesson = false; if (button) button.disabled = false; }
}
// A whole novel is not sent for translation at once; the reader translates each passage as it is read.
const PREFETCH_LIMIT = 100_000;
function saveCustom(item, message, open = true) {
  if (restoringBackup || lessonEditSaving) return false;
  if (!saveProgress()) { if ($(message)) $(message).textContent = t('notice.storageFail'); return false; }
  rememberTranslations(item.sentenceTranslations);
  delete item.sentenceTranslations;
  const current = lesson();
  const custom = addCustomLesson(lessons.filter(entry => entry.custom), item);
  const builtIn = lessons.filter(entry => !entry.custom);
  lessons.splice(0, lessons.length, ...builtIn, ...custom);
  const stored = persistLibrary();
  if (!stored) $(message).textContent = t('notice.storageFail');
  updateLessonOptions();
  const prefetch = item.sections?.length && item.text.length > PREFETCH_LIMIT ? item.sections[0].text : item.text;
  const fullSentences = splitSentences(typeable(prefetch));
  const translateAll = () => { if (!passageTranslations(fullSentences, fullSentences, item.translations?.[language.value], language.value)) prepareFullTranslation(fullSentences.map(sentence => sentence.trim()), language.value, item.id); };
  if (!open) { lessonSelect.value = String(Math.max(0, lessons.indexOf(current))); translateAll(); return true; }
  lessonSelect.value = String(lessons.length - 1); updateSections(); $('passage-mode').value = 'full'; mode = 'article'; loadPractice();
  translateAll();
  showView('practice'); currentView = 'practice';
  lessonPreview?.open(Number(lessonSelect.value), false);
  if ($('workspace-notice')) { $('workspace-notice').textContent = stored && !storageError ? '' : t('notice.storageFail'); $('workspace-notice').hidden = stored && !storageError; }
  trail.to('practice');
  return true;
}
// A file or an address may take a while. Whoever has left the page by then is not taken from where they are: the text is put on
// the shelf, and they are told. It is not asked about either, since the question would come out of nowhere.
async function keepImported(item, message, from) {
  if (currentView === from) { const asks = worthTyping(item.text); if (asks !== true && !await asks) return false; }
  if (currentView === from) return saveCustom(item, message);
  if (!saveCustom(item, message, false)) return false;
  announce(t('import.done', { title:item.title }), 5000); if (['world', 'shelf'].includes(currentView)) renderMyShelf(); return true;
}
let prefetchRun = 0, unprepared = null, preparing = null;
function prepareFullTranslation(sentences, code, lessonId = lesson().id) {
  const run = ++prefetchRun, panel = $('translation-progress'), label = $('translation-progress-text'), retry = $('translation-retry');
  const title = lessons.find(item => item.id === lessonId)?.title || '';
  const describe = state => `${t('translation.progress', state)}${title ? ` · ${title}` : ''}`;
  if (panel) panel.hidden = false;
  if (label) label.textContent = describe({done:0, total:new Set(sentences.filter(Boolean)).size});
  if (retry) retry.hidden = true;
  // Once the text has been open, opening another one ends its preparation, as does another language. It goes on when the text is opened again.
  let opened = false; unprepared = null; preparing = { sentences, code, lessonId };
  const wanted = () => {
    const here = activeSettings?.id === lessonId, on = run === prefetchRun && language.value === code && ((opened ||= here) === here);
    if (!on && run === prefetchRun) unprepared = { sentences, code, lessonId };
    return on;
  };
  void translationService.prefetch(sentences, code, state => {
    if (run !== prefetchRun) return;
    if (label) {
      label.textContent = describe(state);
      if (state.done === state.total && state.failed) label.textContent = `${t('translation.failed', state)}${title ? ` · ${title}` : ''}`;
    }
    if (activeSettings?.id === lessonId && language.value === code && mode === 'article' && !finished && !lesson().translations?.[code]) {
      sentenceTranslations = articleSentences.map(sentence => translationService.get(sentence.trim(), code));
      // Translation is back: the word that it is not goes.
      if (sentenceTranslations.some(Boolean) && hintKey?.[0] === 'hint.translateFail') setHint(baseHint());
      paintArticle();
    }
  }, wanted).then(complete => {
    if (run !== prefetchRun) return;
    if (complete) preparing = null;
    if (panel) panel.hidden = complete;
    if (retry) { retry.hidden = complete; retry.onclick = () => prepareFullTranslation(sentences, code, lessonId); }
  });
}
const newId = () => `custom-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
let lessonEditOriginal = null, lessonEditUncertain = false;
$('edit-lesson')?.addEventListener('click', () => {
  const item = lesson(), dialog = $('lesson-edit-dialog');
  if (!dialog?.showModal || !item || item.notebook || restoringBackup || deletingLesson) return;
  if (lessonEditUncertain) { tell(t('lessonEdit.uncertain')); return; }
  try {
    $('lesson-edit-text').value = editableLessonText(item);
    $('lesson-edit-name').value = t('lessonEdit.copyTitle', {title:String(item.title || '').slice(0, 80)}).slice(0, 100);
  } catch { tell(t('lessonEdit.failed')); return; }
  lessonEditOriginal = item;
  $('lesson-edit-error').textContent = '';
  holdClock(); closeMenu(); dialog.showModal(); $('lesson-edit-name').focus();
});
$('lesson-edit-dialog')?.addEventListener('cancel', event => { if (lessonEditSaving) event.preventDefault(); });
$('lesson-edit-dialog')?.addEventListener('close', () => {
  if ($('lesson-edit-dialog').open || !lessonEditOriginal) return;
  lessonEditOriginal = null;
  $('more-menu')?.querySelector('summary')?.focus();
});
$('lesson-edit-cancel')?.addEventListener('click', () => {
  if (lessonEditSaving) return;
  $('lesson-edit-dialog').close(); lessonEditOriginal = null;
  $('more-menu')?.querySelector('summary')?.focus();
});
$('lesson-edit-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  if (lessonEditSaving) return;
  const asks = worthTyping($('lesson-edit-text').value); if (asks !== true && !await asks) return;
  if (lessonEditSaving || !lessonEditOriginal || restoringBackup || deletingLesson || publishingCount) return;
  const dialog = $('lesson-edit-dialog'), error = $('lesson-edit-error'), button = $('lesson-edit-save'), cancel = $('lesson-edit-cancel'), name = $('lesson-edit-name'), text = $('lesson-edit-text');
  error.textContent = '';
  let copy, persisted = false; const original = lessonEditOriginal;
  try {
    let id;
    for (let i = 0; i < 10; i++) { const candidate = newId(); if (!lessons.some(item => item.id === candidate)) { id = candidate; break; } }
    copy = createEditedLessonCopy({ original:lessonEditOriginal, id, title:name.value, text:text.value });
    if (!saveProgress()) throw new Error('progress save failed');
    lessonEditSaving = true; button.disabled = true; cancel.disabled = true; name.disabled = true; text.disabled = true; button.textContent = t('lessonEdit.saving');
    await persistEditedCopy(storage, copy);
    persisted = true;
    const savedLessons = readCustomLessons(storage);
    const copyIndex = savedLessons.findIndex(item => item.id === copy.id);
    if (copyIndex < 0) throw new Error('Saved copy is unavailable');
    const builtIn = lessons.filter(item => !item.custom), open = lesson()?.id;
    lessons.splice(0, lessons.length, ...builtIn, ...savedLessons); updateLessonOptions();
    // The browser's Back may have closed the window meanwhile; then the reader stays where they are, with the text they have.
    if (!dialog.open) { lessonSelect.value = String(Math.max(0, lessons.findIndex(item => item.id === open))); announce(t('import.done', { title:copy.title }), 5000); if (['world', 'shelf'].includes(currentView)) renderMyShelf(); }
    else { lessonSelect.value = String(builtIn.length + copyIndex); updateSections(); $('passage-mode').value = 'full'; mode = 'article'; pickerPage = 0; loadPractice(); dialog.close(); lessonPreview?.open(Number(lessonSelect.value), false); }
    lessonEditOriginal = null;
  } catch (failure) {
    lessonEditUncertain = persisted || failure?.code === 'cleanup_failed';
    error.textContent = t(lessonEditUncertain ? 'lessonEdit.uncertain' : 'lessonEdit.failed');
    if (!dialog.open) { lessonEditOriginal = original; try { dialog.showModal(); } catch { tell(error.textContent); } }
  }
  finally { lessonEditSaving = false; button.disabled = lessonEditUncertain; cancel.disabled = false; name.disabled = false; text.disabled = false; button.textContent = t('lessonEdit.save'); }
});
function renderVocabulary() {
  const panel = $('lesson-vocab'), list = $('vocab-list'); if (!panel || !list) return;
  const item = lesson(), words = item.words || [];
  panel.hidden = !words.length;
  if ($('vocab-count')) $('vocab-count').textContent = words.length ? String(words.length) : '';
  list.innerHTML = words.map(word => `<div><dt>${escapeHtml(word[0])}</dt><dd>${escapeHtml(word[languageIndex()] || '—')}</dd></div>`).join('');
  fillWordTranslations(item);
}
// Avoid duplicate requests while allowing a failed translation to be retried later.
const wordAttempts = new Set();
const failedWordTranslations = new Set();
const wordTranslationKey = (item, word, code) => JSON.stringify([item.id, word, code]);
function updateCurrentWordTranslationStatus(item, word, code) {
  if (finished || mode !== 'word' || lesson() !== item || language.value !== code || currentWords()?.[wordIndex]?.[0] !== word) return;
  const button = $('retry-current-translation');
  if (button) button.hidden = !!currentWords()[wordIndex][languageIndex()] || !failedWordTranslations.has(wordTranslationKey(item, word, code));
}
function updateWordTranslationStatus() {
  const item = lesson(), code = language.value;
  const failed = (item.words || []).some(entry => !entry[languageIndex()] && failedWordTranslations.has(wordTranslationKey(item, entry[0], code)));
  const status = $('word-translation-status'), retry = $('word-translation-retry');
  if (status) status.textContent = failed ? t('picker.translationFail') : '';
  if (retry) retry.hidden = !failed;
}
$('word-translation-retry')?.addEventListener('click', () => {
  const item = lesson(), code = language.value;
  for (const entry of item.words || []) if (!entry[languageIndex()] && failedWordTranslations.has(wordTranslationKey(item, entry[0], code))) translateWord(item, entry[0], code);
});
function fillWordTranslations(item) {
  const index = languageIndex();
  // Words that came back without a meaning are asked for again after all others, or a dozen names would keep the rest waiting for good.
  const failed = word => failedWordTranslations.has(wordTranslationKey(item, word[0], language.value)), waiting = (item.words || []).filter(word => !word[index] && !wordAttempts.has(`${item.id}\u0000${language.value}\u0000${word[0]}`));
  for (const entry of [...waiting.filter(word => !failed(word)), ...waiting.filter(failed)].slice(0, 12)) {
    const key = `${item.id}\u0000${language.value}\u0000${entry[0]}`;
    if (wordAttempts.has(key)) continue;
    wordAttempts.add(key); translateWord(item, entry[0], language.value).finally(() => wordAttempts.delete(key));
  }
}
function renderPicker() {
  const panel = $('word-picker');
  if (!panel) return;
  updateWordTranslationStatus();
  const item = lesson(); panel.hidden = !item.custom;
  if (!item.custom) return;
  const section = item.sections && $('section-mode').value !== 'all' ? item.sections[Number($('section-mode').value)] : null;
  const text = section?.text || item.text;
  const selected = new Set((item.words || []).map(word => word[0]));
  const page = wordPage(text, $('word-search').value, item.knownWords || [], pickerPage);
  pickerPage = page.page;
  $('word-candidates').innerHTML = page.words.length ? page.words.map(word => `<div class="candidate"><label><input type="checkbox" value="${escapeHtml(word)}" ${selected.has(word) ? 'checked' : ''}><span>${escapeHtml(word)}</span></label><button type="button" class="known-word" data-word="${escapeHtml(word)}" aria-label="${escapeHtml(t('picker.knownAria', { word }))}">${escapeHtml(t('picker.known'))}</button></div>`).join('') : `<p class="picker-empty">${escapeHtml(t('picker.empty'))}</p>`;
  if ($('candidate-page')) $('candidate-page').textContent = `${page.page + 1} / ${page.pages}`;
  if ($('candidate-prev')) $('candidate-prev').disabled = page.page === 0;
  if ($('candidate-next')) $('candidate-next').disabled = page.page + 1 >= page.pages;
  if ($('picker-count')) $('picker-count').textContent = selected.size ? String(selected.size) : '';
  $('selected-words').innerHTML = selected.size ? `<span>${escapeHtml(t('picker.selected', { n:selected.size }))}</span> ${[...selected].map(word => `<button type="button" class="selected-word" data-remove-word="${escapeHtml(word)}" aria-label="${escapeHtml(t('picker.removeAria', { word }))}">${escapeHtml(word)} ×</button>`).join(' ')}` : escapeHtml(t('picker.none'));
  $('picker-start').disabled = !selected.size;
}
$('word-search')?.addEventListener('input', () => { pickerPage = 0; renderPicker(); });
$('candidate-prev')?.addEventListener('click', () => { pickerPage--; renderPicker(); });
$('candidate-next')?.addEventListener('click', () => { pickerPage++; renderPicker(); });
$('known-reset')?.addEventListener('click', () => { lesson().knownWords = []; persistLibrary(); pickerPage = 0; renderPicker(); });
function prepareWordListChange(again) {
  const saved = hasModeSnapshots(storage, lesson().id, 'word');
  const hasProgress = (mode === 'word' && !finished && (input || wordIndex || errors)) || saved;
  if (hasProgress && !sure(t('confirm.words'), again)) return false;
  if (saved && !clearModeSnapshots(storage, lesson().id, 'word')) { setHint('hint.saveFail'); return false; }
  if (mode === 'word') { mode = 'article'; loadPractice(); }
  return true;
}
$('selected-words')?.addEventListener('click', function act(event) {
  const word = event.target.dataset?.removeWord;
  if (!word || !prepareWordListChange(() => act(event))) return;
  const hadFocus = document.activeElement === event.target;
  const index = hadFocus ? [...$('selected-words').querySelectorAll('[data-remove-word]')].indexOf(event.target) : -1;
  const item = lesson(); item.words = item.words.filter(entry => entry[0] !== word);
  persistLibrary(); noteWords({ remove:[word] }); renderPicker(); $('word-mode').disabled = !item.words.length;
  if (hadFocus) { const buttons = [...$('selected-words').querySelectorAll('[data-remove-word]')]; (buttons[Math.min(index, buttons.length - 1)] || $('word-search')).focus({ preventScroll:true }); }
});
$('word-candidates')?.addEventListener('click', function act(event) {
  const word = event.target.dataset?.word;
  if (!word) return;
  if (!prepareWordListChange(() => act(event))) return;
  const hadFocus = document.activeElement === event.target;
  const index = hadFocus ? [...$('word-candidates').querySelectorAll('.known-word')].indexOf(event.target) : -1;
  const item = lesson(); item.knownWords ||= [];
  if (!item.knownWords.includes(word)) item.knownWords.push(word);
  item.words = item.words.filter(entry => entry[0] !== word);
  persistLibrary(); noteWords({ remove:[word] });
  renderPicker();
  $('word-mode').disabled = !item.words.length;
  if (hadFocus) { const buttons = [...$('word-candidates').querySelectorAll('.known-word')]; (buttons[Math.min(index, buttons.length - 1)] || $('word-search')).focus({ preventScroll:true }); }
});
$('word-candidates')?.addEventListener('change', async function act(event) {
  const target = event.target;
  if (target.type !== 'checkbox') return;
  const wanted = target.checked;
  if (!prepareWordListChange(() => { target.checked = wanted; act(event); })) { target.checked = !wanted; return; }
  const hadFocus = document.activeElement === target;
  const item = lesson(), word = target.value;
  item.words ||= [];
  if (target.checked && !item.words.some(entry => entry[0] === word)) item.words.push([word, '', '', '']);
  if (!target.checked) item.words = item.words.filter(entry => entry[0] !== word);
  persistLibrary();
  noteWords(target.checked ? { add:[word], text:item.text } : { remove:[word] });
  renderPicker();
  if (hadFocus) [...$('word-candidates').querySelectorAll('input[type="checkbox"]')].find(input => input.value === word)?.focus({ preventScroll:true });
  $('word-mode').disabled = !item.words.length;
  if (!target.checked) return;
  translateWord(item, word, language.value);
});
async function translateWord(item, word, selectedLanguage) {
  const index = ({zh:1, ja:2, ko:3})[selectedLanguage];
  const selectedEntry = item.words.find(entry => entry[0] === word);
  const retryEntry = lesson() === item ? retryWords?.find(entry => entry[0] === word) : null;
  if ((retryEntry || selectedEntry)?.[index]) return;
  let succeeded = false;
  try {
    const translations = await requestTranslation([word], selectedLanguage);
    if (restoringBackup || lessonEditSaving) return;
    const currentEntry = item.words.find(entry => entry[0] === word);
    const currentRetry = retryEntry && retryWords?.includes(retryEntry) ? retryEntry : null;
    if (currentEntry?.[index] || currentRetry?.[index] || (item.notebook && notebook.find(note => note.word === word.toLowerCase())?.translations?.[selectedLanguage])) return;
    const translation = typeof translations[0] === 'string' && translations[0].trim().toLowerCase() !== word.toLowerCase() ? translations[0] : '';
    if (!translation) return;
    succeeded = true;
    const entry = item.words.find(value => value[0] === word);
    // The notebook takes this one word in this one language, and only where it has nothing: the reader may have written a meaning since.
    const missing = entry && notebook.some(note => note.word === word.toLowerCase() && !note.translations[selectedLanguage]);
    if (missing) notebook = updateWordTranslation(notebook, word.toLowerCase(), selectedLanguage, translation);
    // The notebook's lesson is made anew with every change, so the one that asked may have been replaced.
    const row = item.notebook && lessons.find(one => one.notebook)?.words.find(value => value[0] === word); if (row && !row[index]) row[index] = translation;
    if (entry) { entry[index] = translation; persistWords(item); if (lesson() === item) renderVocabulary(); }
    if (missing && !item.notebook) {
      if (!saveNotebook(storage, notebook)) setHint('result.pickStorage');
      syncNotebookLesson();
      renderNotebook();
    }
    if (retryEntry && retryWords?.includes(retryEntry)) { retryEntry[index] = translation; scheduleProgress(); }
    if (!finished && mode === 'word' && lesson() === item && currentWords()[wordIndex]?.[0] === word && language.value === selectedLanguage) exercise.querySelector('.translation').textContent = translation || t('word.noTranslation');
  } catch { /* Word practice remains available without a translation. */ }
  finally {
    const key = wordTranslationKey(item, word, selectedLanguage);
    const currentRetry = retryEntry && retryWords?.includes(retryEntry) && lesson() === item ? retryEntry : null;
    if (succeeded || item.words.find(entry => entry[0] === word)?.[index] || currentRetry?.[index]) failedWordTranslations.delete(key);
    else if (item.words.some(entry => entry[0] === word) || currentRetry) failedWordTranslations.add(key);
    if (lesson() === item && language.value === selectedLanguage) { updateWordTranslationStatus(); updateCurrentWordTranslationStatus(item, word, selectedLanguage); }
  }
}
$('picker-start')?.addEventListener('click', () => setMode('word'));
async function publishLesson(item, category = '', license = '') {
  if (restoringBackup) throw new Error(t('backup.restoring'));
  if (storage?.volatile) throw new Error(t('notice.storageFail'));
  publishingCount++;
  try {
    const workbook = createWorkbook(item, translationCache);
    if (category) workbook.lesson.category = category;
    if (license) workbook.lesson.license = license;
    const body = JSON.stringify(workbook); readWorkbook(body);
    const { id, ownerKey } = createPublicationIdentity();
    const ownerKeys = readOwnerKeys(); ownerKeys[id] = ownerKey;
    try {
      storage.setItem('lingtype-published-keys', JSON.stringify(ownerKeys));
      if (readOwnerKeys()[id] !== ownerKey) throw new Error('Owner key was not saved');
    }
    catch { throw new Error(t('notice.storageFail')); }
    let data, uncertain = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await withPublicAttemptTimeout(async signal => {
          const response = await fetch('/api/workbooks', {method:'POST', headers:{'Content-Type':'application/json', 'X-Publication-Id':id, 'X-Owner-Key':ownerKey}, body, signal});
          return { response, data:await response.json() };
        });
        const response = result.response; data = result.data;
        if (!response.ok && ((response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status)) || response.status === 507)) throw Object.assign(new Error((data.error || '').startsWith('圖書館') ? t('share.refused') : data.error || ''), { rejected:true, refused:(data.error || '').startsWith('圖書館') });
        if (!response.ok || data.id !== id || data.ownerKey !== ownerKey) throw new Error('Publication response was not confirmed');
        break;
      } catch (error) {
        if (error.rejected && !uncertain) throw error;
        uncertain = true; data = null;
      }
    }
    if (!data) throw Object.assign(new Error('Publication response was not confirmed'), { publicationId:id });
    // Each publication is a separate snapshot. A book of one's own is the shelf's copy of its first one;
    // a story of the house, or a book already public, keeps its identity, and a later snapshot gets a copy when it is added.
    linkShared(lessons.find(one => one.id === item.id), id, category);
    reward('share', item.id);
    return { data, canUnpublish:true };
  } finally { publishingCount--; }
}
$('publish-workbook')?.addEventListener('click', async () => {
  closeMenu();
  // The reader shares through the library's upload dialog; a browser without
  // dialogs asks for confirmation and shares the book directly.
  if (!lesson()?.notebook && openShareDialog(Number(lessonSelect.value))) return;
  if (!await ask(t('confirm.publish'))) return;
  const button = $('publish-workbook'); button.disabled = true;
  try {
    const { data, canUnpublish } = await publishLesson(lesson());
    const notice = $('workspace-notice');
    const url = new URL(globalThis.location.href); url.hash = `book-${data.id}`;
    notice.textContent = t(['localhost','127.0.0.1'].includes(url.hostname) ? 'notice.local' : 'notice.shared') + ' ';
    const link = document.createElement('a'); link.href = url.href; link.textContent = url.href; notice.append(link); notice.hidden = false;
    if (!canUnpublish) notice.append(document.createTextNode(` ${t('notice.keyFail', { key:data.ownerKey })}`));
  } catch (error) { setHint(error.publicationId ? 'hint.publishUnknown' : 'hint.publishFail', error.publicationId ? { id:error.publicationId } : { error:localError(error.message, 'public.loadFail') }); }
  finally { button.disabled = false; }
});
$('export-workbook')?.addEventListener('click', () => {
  closeMenu();
  try {
    const json = JSON.stringify(createWorkbook(lesson(), translationCache), null, 2);
    readWorkbook(json);
    const blob = new Blob([json], {type:'application/json'});
    if (blob.size > 2_000_000) throw new Error(t('import.workbookBig'));
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${lesson().title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'lingtype'}.lingtype.json`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setHint('hint.exported');
  } catch { setHint('hint.exportFail'); }
});
// Translations that came with an import (a video's human subtitles) are stored as if already translated.
function rememberTranslations(byLanguage) {
  translationService.remember(byLanguage);
}
// What can hardly be typed is still the reader's to keep; it is only said before.
const worthTyping = text => !hardlyEnglish(text) || ask(t('import.hardlyEnglish'), t('import.keepAnyway'));
function importedLesson(data, category) {
  const sections = importedSections(data.text, data.sections, data.figures, data.pages);
  const sourceUrl = /^https?:\/\/[^\s]+$/.test(data.sourceUrl || '') ? data.sourceUrl : '';
  return { id:newId(), custom:true, title:(data.title || t('import.defaultTitle')).slice(0, 100), category, text:data.text, ...(sections ? { sections } : {}), ...(sourceUrl ? { sourceUrl } : {}), ...(data.authors ? { authors:data.authors } : {}), ...(data.license ? { license:data.license } : {}), ...(data.formulas?.length ? { formulas:cleanFormulas(data.formulas) } : {}), ...(data.figures?.length ? { figures:cleanFigures(data.figures) } : {}), ...(data.sentenceTranslations ? { sentenceTranslations:data.sentenceTranslations } : {}), translations:{ zh:'', ja:'', ko:'' }, words:[] };
}
// Files: practice books and subtitles are read here; documents go to the server to have their text pulled out.
async function readLessonFile(file) {
  if (file.size > 20_000_000) throw Object.assign(new Error(''), {code:'file_big'});
  const name = file.name.toLowerCase();
  let item, pdfTextOnly = false;
  if (name.endsWith('.json')) { item = readWorkbook(await file.text()); item.id = newId(); }
  else if (/\.(srt|vtt)$/.test(name)) item = importedLesson({ title:file.name.replace(/\.(srt|vtt)$/i, ''), text:parseSubtitles(decodeSubtitleFile(await file.arrayBuffer())) }, 'subtitles');
  else {
    const response = await fetch(`/api/extract?name=${encodeURIComponent(file.name)}`, { method:'POST', headers:{ 'Content-Type':'application/octet-stream' }, body:file });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || ''), {code:data.code});
    item = importedLesson(data, 'document');
    // A PDF is kept here as it is, so its pages can be shown beside their text.
    const isPdf = name.endsWith('.pdf');
    const pages = isPdf ? pageFigures({ ...data, sections:item.sections }) : [];
    if (pages.length && database) {
      try { await database.write(pdfKey(item.id), file); item.figures = pages; }
      catch { pdfTextOnly = true; }
    } else if (isPdf && data.pages?.length) pdfTextOnly = true;
  }
  return { item, pdfTextOnly };
}
function fileErrorMessage(error) {
  return error.code === 'file_big' ? t('import.fileBig') : error.code === 'pdf_page_limit' ? t('import.pdfPageLimit') : error.code === 'epub_spine_invalid' ? t('import.epubSpineInvalid') : error instanceof SyntaxError ? t('import.needServer') : t('import.fileFail', { error:localError(error.message, 'import.fileBad') });
}
async function importFile(file) {
  const message = $('workbook-message'), from = currentView;
  if (!file || !message) return;
  if (file.size > 20_000_000) { message.textContent = t('import.fileBig'); return; }
  message.textContent = t('import.reading');
  try {
    const { item, pdfTextOnly } = await readLessonFile(file);
    message.textContent = '';
    if (!await keepImported(item, 'workbook-message', from)) { if (!message.textContent) message.textContent = t('import.cancelled'); if (item.figures?.some(figure => figure.kind === 'page')) database?.remove(pdfKey(item.id)).catch(() => {}); }
    else if (pdfTextOnly) {
      if (!message.textContent) message.textContent = t('import.pdfTextOnly');
      const notice = $('workspace-notice');
      if (notice) { notice.textContent = [notice.hidden ? '' : notice.textContent, t('import.pdfTextOnly')].filter(Boolean).join(' '); notice.hidden = false; }
    } else if (!message.textContent) message.textContent = t('import.done', { title:item.title });
  } catch (error) { message.textContent = fileErrorMessage(error); }
}
$('document-file')?.addEventListener('change', event => { importFile(event.target.files?.[0]); event.target.value = ''; });
$('backup-export')?.addEventListener('click', async () => {
  if (lessonEditSaving) { $('backup-message').textContent = t('lessonEdit.saving'); return; }
  if (deletingLesson) { $('backup-message').textContent = t('backup.deletePending'); return; }
  if (publishingCount) { $('backup-message').textContent = t('backup.publishPending'); return; }
  if (restoringBackup) { $('backup-message').textContent = t('backup.restoring'); return; }
  if (!saveProgress()) { $('backup-message').textContent = t('backup.exportFailed'); return; }
  try {
    await storage.flush?.();
    const backup = await createBackupWithPdfs(storage, database);
    if (publishingCount || lessonEditSaving || JSON.stringify(createBackup(storage).data) !== JSON.stringify(backup.data)) throw new Error('Data changed during backup');
    const file = JSON.stringify(backup);
    if (new Blob([file]).size > MAX_BACKUP_BYTES) throw new Error('Backup too large');
    await verifyBackup(readBackup(file));
    if (lessonEditSaving || JSON.stringify(createBackup(storage).data) !== JSON.stringify(backup.data)) throw new Error('Data changed during backup');
    const url = URL.createObjectURL(new Blob([file], {type:'application/json'}));
    const link = document.createElement('a'); link.href = url; link.download = 'lingtype-backup.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('backup-message').textContent = t('backup.exported');
  } catch { $('backup-message').textContent = t('backup.exportFailed'); }
});
$('backup-file')?.addEventListener('change', async event => {
  const file = event.target.files?.[0]; event.target.value = '';
  if (!file) return;
  const message = $('backup-message');
  if (lessonEditSaving) { message.textContent = t('lessonEdit.saving'); return; }
  if (deletingLesson) { message.textContent = t('backup.deletePending'); return; }
  if (!database || storage?.volatile || !storage?.flush) { message.textContent = t('backup.unavailable'); return; }
  let json, parsed;
  try { if (file.size > MAX_BACKUP_BYTES) throw new Error('large'); json = await file.text(); parsed = readBackup(json); await verifyBackup(parsed); await verifyLegacyPdfCompatibility(parsed, database); }
  catch (error) { message.textContent = t(error.code === 'legacy_pdf_conflict' ? 'backup.legacyPdfConflict' : 'backup.invalid'); return; }
  if (!await ask(t('backup.confirm') + (hasUnverifiedPdfs(parsed) ? `\n\n${t('backup.legacyPdfWarning')}` : ''))) return;
  if (lessonEditSaving) { message.textContent = t('lessonEdit.saving'); return; }
  if (deletingLesson) { message.textContent = t('backup.deletePending'); return; }
  if (publishingCount) { message.textContent = t('backup.publishPending'); return; }
  if (postingCommentCount) { message.textContent = t('backup.commentPending'); return; }
  holdClock();
  if (!saveProgress()) { message.textContent = t('backup.failed'); return; }
  try {
    restoringBackup = true;
    await stageBackupRestore(storage, database, json);
    globalThis.location.reload();
  } catch (error) {
    restoringBackup = false;
    message.textContent = t(error?.code === 'legacy_pdf_conflict' ? 'backup.legacyPdfConflict' : 'backup.failed');
    flushPublicAttempts();
  }
});
const dropzone = $('dropzone');
for (const type of ['dragenter', 'dragover']) dropzone?.addEventListener(type, event => { event.preventDefault(); dropzone.classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) dropzone?.addEventListener(type, () => dropzone.classList.remove('dragging'));
dropzone?.addEventListener('drop', event => { event.preventDefault(); importFile(event.dataTransfer?.files?.[0]); });
$('import-form').addEventListener('submit', async event => {
  event.preventDefault();
  const text = tidyPasted($('import-text').value);
  if (!text) return;
  const item = importedLesson({ title:$('import-title').value.trim(), text }, 'custom');
  item.translations[language.value] = $('import-translation').value.trim();
  $('import-message').textContent = '';
  const asks = worthTyping(text);
  if (!(asks === true || await asks) || !saveCustom(item, 'import-message')) { if (!$('import-message').textContent) $('import-message').textContent = t('import.cancelled'); return; }
  for (const id of ['import-title', 'import-text', 'import-translation']) $(id).value = '';
  if (!$('import-message').textContent) $('import-message').textContent = t('import.added');
});
// One address box: YouTube subtitles, a web article, or an arXiv paper with its sections.
$('arxiv-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = $('arxiv-submit'), message = $('arxiv-message'), from = currentView; button.disabled = true; message.textContent = t('import.loading');
  try {
    const response = await fetch(`/api/import?url=${encodeURIComponent($('arxiv-url').value.trim())}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '');
    if (Array.isArray(data.sections) && data.sections.length && !data.text) data.text = data.sections.map(section => section.text).join('\n\n');
    const host = (() => { try { return new URL(data.sourceUrl).hostname; } catch { return ''; } })();
    const item = importedLesson(data, host === 'arxiv.org' ? 'arxiv' : /youtube\.com$/.test(host) ? 'youtube' : 'web');
    message.textContent = '';
    if (!await keepImported(item, 'arxiv-message', from)) { if (!message.textContent) message.textContent = t('import.cancelled'); }
    else {
      $('arxiv-url').value = '';
      if (!message.textContent) message.textContent = item.category === 'arxiv' ? t('import.arxivDone', { n:item.sections.length }) : t('import.done', { title:item.title });
    }
  } catch (error) { message.textContent = error instanceof SyntaxError ? t('import.needServer') : t('import.arxivFail', { error:localError(error.message, 'import.urlBad') }); }
  finally { button.disabled = false; }
});
// The community bookshelf: shared books with covers, likes, readers, completion rates, rankings and comments.
const commentTracker = createCommentTracker(storage);
let shelf = cleanShelf(), shelfCategory = '', shelfPage = 1, shelfTotal = 0, shelfCategories = [], openBookId = null, shelfSearchTimer;
let detailVersion = 0, communityRun = 0, likePending = false;
const detailIsCurrent = (id, version) => currentView === 'public' && openBookId === id && detailVersion === version;
const coverVersions = {};
const startedPublic = new Set();
function readerName() { try { return (storage?.getItem('lingtype-reader-name') || '').slice(0, 40); } catch { return ''; } }
function saveReaderName(name) { try { storage?.setItem('lingtype-reader-name', name.slice(0, 40)); } catch { /* the name is used for this visit only */ } }
// Imports file their lessons under short codes; shelves show them by name.
function categoryName(category) { const key = `public.cat.${category}`, name = t(key); return name === key ? localText(category) : name; }
function postCommunity(id, action, body, signal) {
  return Promise.resolve().then(() => fetch(`/api/workbooks/${id}/community/${action}`, {method:'POST', headers:{'Content-Type':'application/json', ...(action === 'comments' ? {'X-Comment-Key':commentKey} : {})}, body:JSON.stringify(body), ...(signal ? {signal} : {})}));
}
function notePublicStart() {
  const id = publicIdOf(lesson());
  if (!id || startedPublic.has(id)) return;
  if (!queuePublicStart(storage, id, visitor)) {
    reportStorageError();
    // Avoid a request on every keystroke when storage fails. Retry in this
    // session even if the reader stops before the network recovers.
    startedPublic.add(id);
    const retry = () => {
      const timer = setTimeout(send, 60000); timer?.unref?.();
    };
    const send = () => {
      if (restoringBackup) { retry(); return; }
      withPublicAttemptTimeout(signal => postCommunity(id, 'start', { visitor }, signal))
        .then(response => { if (![400, 404, 410, 422].includes(response.status)) { if (!response.ok) retry(); } else void askBook(id); }, retry);
    };
    send();
    return;
  }
  startedPublic.add(id);
  flushPublicAttempts();
}
function publicQueueFlusher(pending, drain, action, onSuccess = () => {}) {
  let sending = false, retryTimer;
  return async function flush() {
    if (sending || restoringBackup) return;
    clearTimeout(retryTimer); sending = true;
    let failed = false;
    try {
      const result = await drain(storage, async (bookId, payload) => {
        const version = detailVersion;
        const response = await withPublicAttemptTimeout(signal => postCommunity(bookId, action, payload, signal));
        if (response.ok && !restoringBackup) onSuccess(bookId, version);
        if ([400, 404, 410].includes(response.status)) void askBook(bookId);
        return response;
      }, () => restoringBackup);
      failed = result.retry;
      if (result.discarded || result.capacity) {
        const notice = $('workspace-notice');
        if (notice) { notice.textContent = t(result.discarded ? 'notice.publicAttemptRejected' : 'notice.publicAttemptCapacity'); notice.hidden = false; }
      }
    } finally {
      sending = false;
      if (pending(storage).length && !restoringBackup) {
        if (failed) { retryTimer = setTimeout(flush, 60000); retryTimer?.unref?.(); }
        else queueMicrotask(flush);
      }
    }
  };
}
// A stalled start must not delay a completion, and vice versa.
const flushPublicStarts = publicQueueFlusher(pendingPublicStarts, drainPublicStarts, 'start');
const flushPublicResults = publicQueueFlusher(pendingPublicAttempts, drainPublicAttempts, 'attempts');
const flushPublicReads = publicQueueFlusher(pendingPublicReads, drainPublicReads, 'read', (id, version) => { if (detailIsCurrent(id, version)) loadCommunity(id); });
function flushPublicAttempts() { flushPublicStarts(); flushPublicResults(); flushPublicReads(); }
globalThis.addEventListener?.('online', flushPublicAttempts);
queueMicrotask(flushPublicAttempts);

// A whole book is complete only after every full section has been typed.
function notePublicFinish(record) {
  const item = lesson(), id = publicIdOf(item);
  if (!id || mode !== 'article') return;
  const section = $('section-mode')?.value || 'all';
  const sections = section === 'all' ? [item.text] : item.sections?.map(part => part.text);
  const index = section === 'all' ? 0 : Number(section);
  if (!sections || !Number.isInteger(index) || index < 0 || index >= sections.length || articleText !== typeable(sections[index]).trimEnd()) return;
  const signature = JSON.stringify([passageId(typeable(item.text)), sections.map(text => passageId(typeable(text)))]);
  const counts = typedCounts(articleText, input, autoSeparators);
  if (!recordPublicPart(storage, { bookId:id, signature, index, size:sections.length, counts, elapsed:record.elapsed, author:readerName(), visitor })) {
    const notice = $('workspace-notice');
    if (notice) { notice.textContent = t('notice.storageFail'); notice.hidden = false; }
    return;
  }
  flushPublicAttempts();
}
function showShelf(on) {
  if ($('public-detail')) $('public-detail').hidden = on;
  if ($('public-shelf')) $('public-shelf').hidden = !on; else if ($('public-books')) $('public-books').hidden = !on;
  if (on) { openBookId = null; detailBook = null; detailVersion++; communityRun++; likePending = false; }
}
const levelName = book => levelOf(book) ? t(`level.${levelOf(book)}`) : '';
function coverHtml(book, size = '') {
  const [ink, paper] = coverColors(book.id), version = coverVersions[book.id] ? `?v=${coverVersions[book.id]}` : '';
  return `<div class="cover${size}" style="--ink:${ink};--paper:${paper};--fit:${Math.min(1, 11 / Math.max(...book.title.split(/[\s-]+/).map(word => word.length))).toFixed(2)}"><span class="cover-tag">${escapeHtml(categoryName(book.category) || t('book.languageShort'))}</span>${levelOf(book.of || book) ? `<span class="cover-level">${escapeHtml([t(`level.${levelOf(book.of || book)}`), bridge.short(book.of || book)].filter(Boolean).join(' · '))}</span>` : ''}${book.title.length > 45 ? '' : coverPicture(book.id, book.title)}<span class="cover-title" lang="en">${escapeHtml(book.title)}</span>${book.hasCover ? `<img src="/api/workbooks/${book.id}/cover${version}" alt="" loading="lazy">` : ''}</div>`;
}
const rateText = book => book.completionRate === null ? t('public.rateNone') : t('public.rate', { n:book.completionRate });
function renderShelf() {
  const list = $('public-books'), message = $('public-message'); if (!list || !message) return;
  const books = shelf.books;
  const ownerKeys = readOwnerKeys();
  message.textContent = books.length ? '' : ($('public-search')?.value.trim() || shelfCategory ? t('public.noMatch') : t('public.empty'));
  list.innerHTML = books.map(book => `<li class="shelf-book"><button class="cover-button" type="button" data-book-id="${book.id}" tabindex="-1" aria-hidden="true">${coverHtml(book)}</button><h3><button class="book" type="button" data-book-id="${book.id}">${escapeHtml(book.title)}</button></h3><p class="book-meta">${escapeHtml([levelName(book), bridge.text(book), categoryName(book.category), book.authors.slice(0, 3).join(', ') + (book.authors.length > 3 ? ', …' : ''), book.words ? t('public.minutes', { n:typingMinutes(book.words) }) : ''].filter(Boolean).join(' · '))}</p><p class="book-stats"><span aria-label="${escapeHtml(t('public.likesAria', { n:book.likes }))}">♥ ${book.likes}</span><span>${escapeHtml(t('public.reads', { n:book.reads }))}</span><span>${escapeHtml(rateText(book))}</span>${book.readingNow ? `<span class="now-reading">${escapeHtml(t('public.readingNow', { n:book.readingNow }))}</span>` : ''}</p>${ownerKeys[book.id] ? `<button class="btn-quiet" type="button" data-remove-book="${book.id}">${escapeHtml(t('public.remove'))}</button>` : ''}</li>`).join('');
  bridge.paint(shelfPage === 1 && !shelfCategory && !$('public-search')?.value.trim());
  const pages = Math.max(1, Math.ceil(shelfTotal / 24));
  if ($('public-pagination')) $('public-pagination').hidden = pages <= 1;
  if ($('public-page')) $('public-page').textContent = t('public.page', { page:shelfPage, pages });
  if ($('public-prev')) $('public-prev').disabled = shelfPage <= 1;
  if ($('public-next')) $('public-next').disabled = shelfPage >= pages;
  if (['world', 'shelf'].includes(currentView)) renderMyShelf();
}
function renderFilters() {
  const box = $('public-filters'); if (!box) return;
  const all = shelfCategories;
  if (!all.includes(shelfCategory)) shelfCategory = '';
  // Even a single named category can be useful when other books are uncategorized.
  box.hidden = all.length === 0;
  box.innerHTML = ['', ...all].map(category => `<button type="button" class="filter" data-category="${escapeHtml(category)}" aria-pressed="${category === shelfCategory}">${escapeHtml(category ? categoryName(category) : t('public.all'))}</button>`).join('');
}
function rankingHtml(rows, withTitle) {
  return rows.map((row, index) => `<li><strong>${String(index + 1).padStart(2, '0')}</strong><div><b>${escapeHtml(localText(row.author))}</b>${withTitle ? `<button class="link" type="button" data-book-id="${row.bookId}">${escapeHtml(row.title)}</button>` : `<span>${escapeHtml(t('public.accuracy', { n:Math.round(row.accuracy) }))}</span>`}</div><span class="wpm">${Math.round(row.wpm)} WPM</span></li>`).join('');
}
const when = date => { const value = new Date(date); return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString(dateLocale[language.value]); };
const quoted = comment => comment.quote ? `<blockquote class="quoted" lang="en">${escapeHtml(comment.quote)}</blockquote>` : '';
const said = comment => comment.text ? `<p class="quote">${escapeHtml(comment.text)}</p>` : '';
function renderRail() {
  const { week, activity } = shelf;
  if ($('public-week-text')) $('public-week-text').textContent = week.readers || week.finished || week.comments ? t('week.text', week) : t('week.empty');
  if ($('public-activity')) $('public-activity').innerHTML = activity.length ? activity.map(event => `<li><p>${event.kind === 'finished' ? '' : ''}<b>${escapeHtml(event.kind === 'finished' ? t('feed.finished', { author:localText(event.author) }) : t('feed.shared'))}</b> <button class="link" type="button" data-book-id="${event.bookId}">${escapeHtml(event.title)}</button></p><small>${escapeHtml(when(event.createdAt))}</small></li>`).join('') : `<li class="rail-empty">${escapeHtml(t('feed.empty'))}</li>`;
  if ($('public-ranking')) $('public-ranking').innerHTML = shelf.ranking.length ? rankingHtml(shelf.ranking, true) : `<li class="rail-empty">${escapeHtml(t('public.rankingEmpty'))}</li>`;
  if ($('public-comments')) $('public-comments').innerHTML = shelf.comments.length ? shelf.comments.map(comment => `<li><p><b>${escapeHtml(localText(comment.author))}</b> · <button class="link" type="button" data-book-id="${comment.bookId}">${escapeHtml(comment.title)}</button></p>${quoted(comment)}${said(comment)}<small>${escapeHtml(when(comment.createdAt))}</small></li>`).join('') : `<li class="rail-empty">${escapeHtml(t('public.recentEmpty'))}</li>`;
}
// A notice, such as a link to a book that is gone, stays over the books.
async function loadPublicBooks(notice = '') {
  const list = $('public-books'), message = $('public-message'); if (!list || !message) return;
  clearTimeout(shelfSearchTimer);
  const run = ++publicRun;
  message.textContent = notice || t('public.loading'); list.innerHTML = '';
  try {
    const params = new URLSearchParams({ query:$('public-search')?.value || '', category:shelfCategory, sort:$('public-sort')?.value || 'likes', page:String(shelfPage), visitor });
    const {response, data} = await withPublicAttemptTimeout(async signal => {
      const response = await fetch(`/api/workbooks?${params}`, {signal});
      return {response, data:await response.json()};
    });
    if (run !== publicRun) return;
    if (!response.ok || !Array.isArray(data.books)) throw new Error(data.error || '');
    shelfTotal = Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : data.books.length;
    const last = Math.max(1, Math.ceil(shelfTotal / 24));
    if (shelfPage > last) { shelfPage = last; return loadPublicBooks(notice); }
    shelfCategories = Array.isArray(data.categories) ? data.categories.filter(value => typeof value === 'string' && value.length <= 40) : [];
    // A selected category can disappear while another reader removes its last
    // book. Re-query the unfiltered shelf instead of presenting its old empty
    // results as though they belonged to the reset filter.
    if (shelfCategory && !shelfCategories.includes(shelfCategory)) {
      shelfCategory = ''; shelfPage = 1; return loadPublicBooks(notice);
    }
    shelf = cleanShelf(data);
    noteCovers(shelf.books);
    renderFilters(); renderShelf(); renderRail(); if (notice) message.textContent = notice;
  } catch (error) { if (run === publicRun) message.textContent = notice || (error.message === 'Community request timed out' ? t('public.loadFail') : localError(error.message, 'public.loadFail')); }
}
function statsText(book) {
  return [`♥ ${book.likes}`, t('public.reads', { n:book.reads }), ...(book.practiceCount ? [t('public.practices', { n:book.practiceCount })] : []), ...(book.readingNow ? [t('public.readingNow', { n:book.readingNow })] : [])].join(' · ');
}
async function openPublicBook(id) {
  const detail = $('public-detail'), message = $('public-message');
  if (!detail || !message || !BOOK_ID.test(id)) return;
  const opener = document.activeElement?.matches?.('[data-book-id]') ? document.activeElement : null;
  clearTimeout(shelfSearchTimer);
  if (started !== null && !paused && !finished) $('pause')?.click();
  const run = bookRun = ++publicRun;
  showView('public'); currentView = 'public'; trail.to(`book-${id}`); showShelf(true); message.textContent = t('public.loading');
  try {
    const {response, data} = await withPublicAttemptTimeout(async signal => {
      const response = await fetch(`/api/workbooks/${id}`, {signal});
      return {response, data:await response.json()};
    });
    if (run !== publicRun) return;
    if (!response.ok) throw Object.assign(new Error(data.error || t('public.notFound')), { gone:response.status === 404 });
    const item = readWorkbook(JSON.stringify(data));
    const book = shelf.books.find(entry => entry.id === id) || cleanShelf({ books:[{ id, title:item.title, category:typeof data.lesson?.category === 'string' ? data.lesson.category : '', authors:item.authors || [] }] }).books[0];
    const owner = readOwnerKeys()[id];
    // Shared before the two were kept as one, or without hearing back from the library.
    if (owner && !lessons.some(entry => entry.publicId === id)) linkShared(lessons.find(entry => entry.custom && !entry.publicId && entry.text === item.text), id);
    const excerpt = item.text.length > 3000 ? `${item.text.slice(0, 3000)}…` : item.text;
    detail.innerHTML = `<button id="public-back" class="btn-quiet back" type="button">${escapeHtml(t('public.back'))}</button><div class="detail-top"><div id="public-cover-box" class="detail-cover">${coverHtml(book, ' large')}</div><div class="detail-info"><p class="eyebrow">${escapeHtml([t('book.language'), categoryName(book.category), levelName(item), bridge.text(item), item.edited ? t('lessonEdit.edited') : ''].filter(Boolean).join(' · '))}</p><h2>${escapeHtml(item.title)}</h2>${(item.source || item.authors?.length || item.license || item.sourceUrl) ? `<p class="book-meta">${escapeHtml([localText(item.source), item.authors?.join(', '), localText(item.license)].filter(Boolean).join(' · '))}${item.sourceUrl ? `${item.source || item.authors?.length || item.license ? ' · ' : ''}<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source.link'))}</a>` : ''}</p>` : ''}<p id="public-stats" class="detail-stats">${escapeHtml(statsText(book))}</p><p class="public-detail-text">${escapeHtml(excerpt)}</p><div class="public-detail-actions"><button id="add-public-book" class="btn primary" type="button">${escapeHtml(t(lessons.some(entry => entry.publicId === id) ? 'public.open' : 'public.add'))}</button><button id="public-like" class="btn like" type="button" aria-pressed="false" disabled>♡ ${book.likes}</button><button id="public-link" class="btn" type="button">${escapeHtml(t('share.friend'))}</button>${owner ? `<button class="btn" id="public-cover-button" type="button">${escapeHtml(t('public.cover'))}</button><input id="public-cover-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button class="btn-quiet" id="public-remove" type="button">${escapeHtml(t('public.remove'))}</button>` : `<button class="btn-quiet" id="public-report" type="button"${reportedBooks.has(id) ? ' disabled' : ''}>${escapeHtml(t('public.bookReport'))}</button>`}<span id="public-detail-message" class="message" role="status"></span></div></div></div><div class="detail-columns"><section><h3>${escapeHtml(t('public.bookRanking'))}</h3><ol id="public-book-ranking" class="rank-list"></ol></section><section><h3>${escapeHtml(t('public.comments'))}</h3><form id="public-comment-form" class="comment-form"><input id="public-name" maxlength="40" autocomplete="nickname" aria-label="${escapeHtml(t('public.name'))}" placeholder="${escapeHtml(t('public.namePlaceholder'))}"><textarea id="public-comment" maxlength="1000" rows="3" required aria-label="${escapeHtml(t('public.comment'))}" placeholder="${escapeHtml(t('public.comment'))}"></textarea><div class="form-foot"><button class="btn" type="submit">${escapeHtml(t('public.post'))}</button></div></form><div id="public-pending-comments"></div><ul id="public-comment-list" class="comment-list"></ul></section></div>`;
    showShelf(false); bookRun = -1; openBookId = id; detailBook = book; communityInfo = null; message.textContent = '';
    if (opener && (document.activeElement === opener || document.activeElement === document.body)) $('public-back')?.focus();
    if ($('public-name')) $('public-name').value = readerName();
    $('add-public-book').addEventListener('click', () => practicePublicBook(id, item));
    $('public-back').addEventListener('click', () => {
      const back = $('public-back');
      showShelf(true); trail.to('public');
      loadPublicBooks().then(() => {
        if (document.activeElement === back || document.activeElement === document.body) {
          (document.querySelector?.(`#public-books .book[data-book-id="${id}"]`) || $('public-search'))?.focus();
        }
      });
    });
    $('public-like')?.addEventListener('click', () => communityInfo ? toggleLike(id) : loadCommunity(id));
    $('public-link')?.addEventListener('click', () => shareLink(id, item.title, $('public-detail-message')));
    $('public-report')?.addEventListener('click', () => reportBook(id));
    $('public-remove')?.addEventListener('click', async event => {
      const button = event.target; button.disabled = true;
      const version = detailVersion, gone = await takeDown(id, $('public-detail-message')); button.disabled = false; if (!gone && adrift()) button.focus();
      if (!gone || !detailIsCurrent(id, version)) return;
      showShelf(true); trail.to('public'); await loadPublicBooks(); $('public-message').textContent = t('public.removed'); $('public-search')?.focus();
    });
    $('public-cover-button')?.addEventListener('click', () => $('public-cover-file')?.click());
    $('public-cover-file')?.addEventListener('change', event => changeCover(id, event.target.files?.[0]));
    $('public-comment-form')?.addEventListener('submit', event => { event.preventDefault(); postComment(id); });
    $('public-pending-comments')?.addEventListener('click', function act(event) {
      const forgetId = event.target.dataset?.forgetComment;
      if (forgetId) {
        if (!commentTracker.pending(id).some(entry => entry.id === forgetId) || !sure(t('public.forgetCommentConfirm'), () => act(event))) return;
        commentTracker.confirm(id, forgetId);
        renderPendingComments(id);
        if ($('public-detail-message')) $('public-detail-message').textContent = commentTracker.isPersistent() ? t('public.commentForgotten') : t('public.commentConfirmStorageFail');
        return;
      }
      const pendingId = event.target.dataset?.pendingComment;
      const draft = commentTracker.pending(id).find(entry => entry.id === pendingId);
      const field = $('public-comment'), name = $('public-name');
      if (draft?.quote) { openQuote(id, draft); return; }
      if (!draft || !field || !name) return;
      if (field.value.trim() && (field.value.trim() !== draft.text || name.value.trim() !== draft.author) && !sure(t('public.restoreDraftConfirm'), () => act(event))) return;
      field.value = draft.text; name.value = draft.author; field.focus();
      if ($('public-detail-message')) $('public-detail-message').textContent = t('public.pendingReady');
    });
    $('public-comment-list')?.addEventListener('click', event => { const comment = event.target.dataset?.removeComment; if (comment) removeComment(id, comment); const reported = event.target.dataset?.reportComment; if (reported) reportComment(id, reported); });
    renderPendingComments(id);
    // Load the detail independently: a stalled read counter must not prevent
    // likes and comments from becoming usable. Refresh only the same view
    // after the counter succeeds; an old response must not supersede a newer
    // book's community request (including reopening the same book).
    loadCommunity(id);
    if (queuePublicRead(storage, id, visitor)) flushPublicReads();
    else {
      reportStorageError();
      const version = detailVersion;
      withPublicAttemptTimeout(signal => postCommunity(id, 'read', { visitor }, signal)).then(response => {
        if (response.ok && detailIsCurrent(id, version)) loadCommunity(id);
      }).catch(() => {});
    }
  } catch (error) {
    if (run !== publicRun) return;
    bookRun = -1; trail.soon();
    message.textContent = error.message === 'Community request timed out' ? t('public.loadFail') : localError(error.message, 'public.notFound');
    if (error.gone) { bookGone(id); trail.to('public'); }
    // Books already shown stay when the library cannot be reached; a book that is gone leaves them.
    if (error.gone || !shelf.books.length) await loadPublicBooks(message.textContent);
  }
}
// The address of a shared book. The server answers it with the book's name, which chat apps show, and opens the book.
async function shareLink(id, title, message) {
  const { origin, hostname } = globalThis.location, url = `${origin}/book/${id}`;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  // Phones have their own share sheet; elsewhere a copied link is quicker.
  if (!local && globalThis.navigator?.share && globalThis.matchMedia?.('(pointer: coarse)').matches) {
    try { await globalThis.navigator.share({ title, url }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  let key = 'share.copied';
  try { await globalThis.navigator.clipboard.writeText(url); } catch { key = 'share.copyFail'; }
  if (message) message.textContent = [t(key, { url }), local ? t('share.local') : ''].filter(Boolean).join(' ');
}
$('book-link')?.addEventListener('click', () => { const item = bookOnPage(); shareLink(item.publicId, item.title, $('book-link-message')); });
// While a shared book is being typed, its other readers are told, and counted.
const PRESENCE_MS = 45000;
let presence = { id:null, at:0 };
function notePresence() {
  const id = publicIdOf(lesson()), now = performance.now();
  if (!id) { if (presence.id) { presence = { id:null, at:0 }; atmosphere.friends(0); } return; }
  if (presence.id === id && now - presence.at < PRESENCE_MS) return;
  if (presence.id !== id) atmosphere.friends(0);
  presence = { id, at:now };
  // Company is a nicety: when it cannot be reached the reader is simply alone.
  withPublicAttemptTimeout(async signal => {
    const response = await postCommunity(id, 'presence', { visitor }, signal), data = await response.json();
    if ([400, 404].includes(response.status)) void askBook(id);
    if (presence.id === id && response.ok) atmosphere.friends(Number.isSafeInteger(data.others) && data.others > 0 ? data.others : 0);
  }).catch(() => {});
}
// Practising a shared book opens the copy already in the library, or adds one that remembers where it came from.
function practicePublicBook(id, item) {
  const index = lessons.findIndex(entry => entry.publicId === id);
  if (index < 0) {
    item.id = newId(); item.publicId = id;
    const known = shelf.books.find(book => book.id === id) || (communityInfo && detailBook); if (known) item.hasCover = known.hasCover;
    if (!saveCustom(item, 'public-detail-message') && $('public-detail-message') && !$('public-detail-message').textContent) $('public-detail-message').textContent = t('public.cancelled');
    return;
  }
  if (!saveProgress()) { if ($('public-detail-message')) $('public-detail-message').textContent = t('notice.storageFail'); return; }
  // The text already open stays as it is; any other goes on where the reader is in it, not at its first chapter.
  if (activeSettings?.id !== lessons[index].id || mode !== 'article' || finished) { lessonSelect.value = String(index); updateSections(); pickerPage = 0; mode = 'article'; loadPractice(true, null, null, restoreArticleScope(lesson())); }
  // Opened before its page is shown, as from the shelf, so it lies closed and its cover can take the focus.
  lessonPreview?.open(index, false); showView('practice'); currentView = 'practice'; if (adrift()) $('book-open')?.focus({ preventScroll:true });
  trail.to('practice');
}
let communityInfo = null, detailBook = null;
function renderPendingComments(id) {
  const list = $('public-pending-comments'); if (!list) return;
  const drafts = commentTracker.pending(id);
  list.innerHTML = drafts.length ? `<p>${escapeHtml(t('public.pendingComments'))}</p><ul>${drafts.map(draft => `<li><button type="button" class="btn-quiet" data-pending-comment="${draft.id}">${escapeHtml(draft.text || draft.quote)}</button> <button type="button" class="btn-quiet" data-forget-comment="${draft.id}" aria-label="${escapeHtml(t('public.forgetCommentAria', { text:(draft.text || draft.quote).slice(0, 80) }))}">${escapeHtml(t('public.forgetComment'))}</button></li>`).join('')}</ul>` : '';
}
async function loadCommunity(id) {
  const version = detailVersion;
  if (!detailIsCurrent(id, version)) return;
  const run = ++communityRun;
  if (!communityInfo && $('public-like')) $('public-like').disabled = true;
  try {
    const { response, data } = await withPublicAttemptTimeout(async signal => {
      const response = await fetch(`/api/workbooks/${id}/community?visitor=${visitor}`, {headers:{'X-Comment-Key':commentKey}, signal});
      return {response, data:await response.json()};
    });
    if (response.status === 404) bookGone(id);
    if (!detailIsCurrent(id, version) || run !== communityRun) return;
    if (!response.ok) throw new Error(data.error || '');
    communityInfo = data; paintCommunity(id);
    if ($('public-detail-message')?.textContent === t('public.statsFail')) $('public-detail-message').textContent = '';
  } catch {
    if (detailIsCurrent(id, version) && run === communityRun) {
      if ($('public-detail-message')) $('public-detail-message').textContent = t('public.statsFail');
      const like = $('public-like');
      if (!communityInfo && like) { like.disabled = false; like.textContent = t('public.retryStats'); like.setAttribute('aria-label', t('public.retryStats')); }
    }
  }
}
// Reported: out of sight here at once and from then on, and with the operator to judge. The latest are remembered in this browser;
// they are no part of a backup, which holds what the reader has made.
const REPORTED = 'lingtype-reported', reportedComments = new Set((() => { try { const ids = JSON.parse(storage?.getItem(REPORTED)); return Array.isArray(ids) ? ids.filter(id => BOOK_ID.test(id)).slice(-300) : []; } catch { return []; } })());
function keepReported() { try { storage?.setItem(REPORTED, JSON.stringify([...reportedComments].slice(-300))); } catch { /* it stays away as long as the page */ } }
async function reportComment(id, commentId) {
  reportedComments.add(commentId); paintCommunity(id);
  try { const response = await postCommunity(id, 'report', { visitor, commentId }); if (!response.ok) throw new Error(); keepReported(); $('public-detail-message').textContent = t('public.commentReported'); }
  catch { reportedComments.delete(commentId); paintCommunity(id); $('public-detail-message').textContent = t('person.reportFail'); }
}
function paintCommunity(id) {
  const info = communityInfo; if (!info) return;
  const book = cleanShelf({ books:[{ id, title:'', ...info, comments:Array.isArray(info.comments) ? info.comments.length : 0 }] }).books[0];
  const revealCover = book.hasCover && detailBook && !detailBook.hasCover;
  const known = shelf.books.find(entry => entry.id === id); if (known) Object.assign(known, { ...book, title:known.title, category:known.category, summary:known.summary, words:known.words, authors:known.authors, hasCover:known.hasCover || book.hasCover });
  noteCovers([book]);
  // A direct share link may not be represented in the current shelf page.
  // Its cover is discovered by the community response after detail renders.
  if (revealCover) {
    detailBook.hasCover = true;
    if ($('public-cover-box')) $('public-cover-box').innerHTML = coverHtml(detailBook, ' large');
  }
  if ($('public-stats')) $('public-stats').textContent = statsText(book);
  const like = $('public-like');
  if (like) { like.disabled = likePending; like.setAttribute('aria-pressed', String(info.liked === true)); like.textContent = `${info.liked ? '♥' : '♡'} ${book.likes}`; like.setAttribute('aria-label', t('public.likesAria', { n:book.likes })); }
  const ranking = (Array.isArray(info.ranking) ? info.ranking : []).filter(row => row && typeof row.author === 'string' && Number.isFinite(row.wpm) && Number.isFinite(row.accuracy));
  if ($('public-book-ranking')) $('public-book-ranking').innerHTML = ranking.length ? rankingHtml(ranking, false) : `<li class="rail-empty">${escapeHtml(t('public.rankingEmpty'))}</li>`;
  const owner = readOwnerKeys()[id];
  const comments = (Array.isArray(info.comments) ? info.comments : []).filter(comment => comment && !reportedComments.has(comment.id) && BOOK_ID.test(comment.id) && typeof comment.author === 'string' && typeof comment.text === 'string');
  if ($('public-comment-list')) $('public-comment-list').innerHTML = comments.length ? comments.map(comment => `<li><p><b>${escapeHtml(localText(comment.author))}</b> <small>${escapeHtml(when(comment.createdAt))}</small>${owner || comment.own === true ? ` <button class="btn-quiet" type="button" data-remove-comment="${comment.id}">${escapeHtml(t('public.deleteComment'))}</button>` : ` <button class="btn-quiet" type="button" data-report-comment="${comment.id}">${escapeHtml(t('person.report'))}</button>`}</p>${quoted(comment)}${said(comment)}</li>`).join('') : `<li class="rail-empty">${escapeHtml(t('public.commentsEmpty'))}</li>`;
}
async function toggleLike(id) {
  const button = $('public-like'), version = detailVersion; if (!button || !communityInfo || likePending) return;
  ++communityRun;
  likePending = true;
  button.disabled = true;
  try {
    const liked = !(communityInfo?.liked);
    const { response, data } = await withPublicAttemptTimeout(async signal => {
      const response = await postCommunity(id, 'like', { visitor, liked }, signal);
      return { response, data:await response.json() };
    });
    if (!response.ok) throw new Error(data.error || '');
    if (!detailIsCurrent(id, version)) return;
    ++communityRun;
    communityInfo = { ...communityInfo, liked, likes:data.likes }; paintCommunity(id);
  } catch (error) { if (detailIsCurrent(id, version) && $('public-detail-message')) $('public-detail-message').textContent = localError(error.message, 'public.likeFail'); }
  finally { if (detailIsCurrent(id, version)) { likePending = false; button.disabled = false; } }
}
async function postComment(id) {
  const field = $('public-comment'), form = $('public-comment-form'), version = detailVersion, message = $('public-detail-message'), previousMessage = message?.textContent;
  if (restoringBackup) { if ($('public-detail-message')) $('public-detail-message').textContent = t('backup.restoring'); return; }
  const raw = field?.value || '', text = raw.trim(), name = $('public-name')?.value.trim() || '';
  const button = form?.querySelector('[type=submit]');
  if (!text || button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const sent = sendComment(id, { author:name, text });
    renderPendingComments(id);
    if (!commentTracker.isPersistent() && $('public-detail-message')) $('public-detail-message').textContent = t('public.commentStorageFail');
    const outcome = await sent;
    if (currentView === 'public' && openBookId === id) renderPendingComments(id);
    if (!detailIsCurrent(id, version)) return;
    if (outcome === 'removed') {
      if ($('public-detail-message')) $('public-detail-message').textContent = [t('public.commentRemoved'), !commentTracker.isPersistent() ? t('public.commentConfirmStorageFail') : ''].filter(Boolean).join(' ');
      return;
    }
    if (field.value === raw && ($('public-name')?.value.trim() || '') === name) field.value = '';
    if (message) {
      if (!commentTracker.isPersistent()) message.textContent = t('public.commentConfirmStorageFail');
      else if (message.textContent === previousMessage) message.textContent = '';
    }
    loadCommunity(id);
  } catch (error) {
    if (detailIsCurrent(id, version) && $('public-detail-message')) $('public-detail-message').textContent = commentError(error);
  }
  finally { if (button) button.disabled = false; }
}
// Sends a comment, or a quoted sentence with or without one. Until the server
// confirms it, the tracker keeps it so that sending again cannot post it twice.
async function sendComment(id, { author, text, quote = '' }) {
  postingCommentCount++;
  try {
    saveReaderName(author);
    const commentId = commentTracker.begin(id, author, text, quote);
    const { response, data } = await withPublicAttemptTimeout(async signal => {
      const response = await postCommunity(id, 'comments', { author, text, commentId, ...(quote ? { quote } : {}) }, signal);
      return { response, data:await response.json() };
    });
    if (response.status === 410) { commentTracker.confirm(id, commentId); return 'removed'; }
    if (!response.ok) throw Object.assign(new Error(data.error || ''), {definitive:(response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status)) || response.status === 507});
    if (data.id !== commentId) throw new Error('Comment response was not confirmed');
    commentTracker.confirm(id, commentId);
    // A few words of one's own, once for each book.
    if ([...text].length >= 10) reward('note', id);
    return 'sent';
  } finally { postingCommentCount--; }
}
const commentError = error => [error.definitive ? localError(error.message, 'public.postFail') : t('public.commentUnknown'), !commentTracker.isPersistent() ? t('public.commentStorageFail') : ''].filter(Boolean).join(' ');
// The sentence being typed can be shared from the text; a quote not yet confirmed can be sent again from the book's page.
let quoting = null, quoteSending = false;
function openQuote(id, draft) {
  const dialog = $('quote-dialog'); if (!dialog?.showModal) return;
  // Closed by the browser's Back while it was being sent, it comes back as it was.
  if (quoteSending || quoting?.unsent && quoting.id === id && quoting.quote === draft.quote) { quoting.unsent = false; dialog.showModal(); return; }
  quoting = { id, quote:draft.quote };
  $('quote-text').textContent = draft.quote; $('quote-thought').value = draft.text || ''; $('quote-name').value = draft.author ?? readerName(); $('quote-error').textContent = '';
  dialog.showModal();
}
function shareQuote() {
  const item = lesson(), sentence = sentenceAt(articleSentences, input.length).text.trim();
  if (sentence && publicIdOf(item)) openQuote(item.publicId, { quote:plainText(sentence, item.formulas).slice(0, 500) });
}
// It stays open until the answer comes, so a late answer cannot touch another quote.
$('quote-cancel')?.addEventListener('click', () => { if (!quoteSending) $('quote-dialog').close(); });
$('quote-dialog')?.addEventListener('cancel', event => { if (quoteSending) event.preventDefault(); });
$('quote-dialog')?.addEventListener('close', () => { if (currentView === 'practice' && !finished && !paused) $('typing')?.focus({ preventScroll:true }); });
$('quote-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const buttons = [...event.target.querySelectorAll('button')], { id, quote } = quoting;
  if (quoteSending) return;
  if (restoringBackup) { $('quote-error').textContent = t('backup.restoring'); return; }
  quoteSending = true; for (const button of buttons) button.disabled = true;
  $('quote-error').textContent = t('quote.sending');
  try {
    const outcome = await sendComment(id, { author:$('quote-name').value.trim(), text:$('quote-thought').value.trim(), quote });
    $('quote-dialog').close();
    announce(t(outcome === 'removed' ? 'public.commentRemoved' : 'quote.sent'));
    if (openBookId === id) { renderPendingComments(id); loadCommunity(id); }
  } catch (error) { $('quote-error').textContent = commentError(error); if (!$('quote-dialog').open) { quoting.unsent = true; announce(commentError(error), 8000); } }
  finally { quoteSending = false; for (const button of buttons) button.disabled = false; }
});
const deletingComments = new Set();
async function removeComment(id, comment) {
  const version = detailVersion;
  if (!BOOK_ID.test(comment) || deletingComments.has(comment) || !await ask(t('public.deleteConfirm'), t('ask.delete')) || deletingComments.has(comment)) return;
  deletingComments.add(comment);
  try {
    const {response, data} = await withPublicAttemptTimeout(async signal => {
      const response = await fetch(`/api/workbooks/${id}/community/comments/${comment}`, { method:'DELETE', headers:{'X-Owner-Key':readOwnerKeys()[id] || '', 'X-Comment-Key':commentKey}, signal });
      return {response, data:await response.json()};
    });
    if (!response.ok) throw Object.assign(new Error(data.error || ''), {definitive:response.status >= 400 && response.status < 500 && response.status !== 408});
    if (detailIsCurrent(id, version)) loadCommunity(id);
  } catch (error) {
    if (detailIsCurrent(id, version)) {
      if ($('public-detail-message')) $('public-detail-message').textContent = error.definitive ? localError(error.message, 'public.postFail') : t('public.commentDeleteUnknown');
      if (!error.definitive) loadCommunity(id);
    }
  } finally { deletingComments.delete(comment); }
}
async function sendCover(id, file) {
  if (!file) return;
  if (file.size > 2_000_000) throw new Error(t('public.coverBig'));
  let sent = false;
  try {
    await withPublicAttemptTimeout(async (signal, expired) => {
      for (let retry = 0; retry < 3; retry++) {
        if (expired()) throw new Error('Cover upload timed out');
        const revisionResponse = await fetch(`/api/workbooks/${id}/cover-revision`, { signal });
        const revision = await revisionResponse.json();
        if (expired()) throw new Error('Cover upload timed out');
        if (!revisionResponse.ok || !Number.isSafeInteger(revision.revision) || revision.revision < 0) throw Object.assign(new Error(revision.error || ''), { definitive:true });
        sent = true;
        const response = await fetch(`/api/workbooks/${id}/cover`, { method:'POST', headers:{'Content-Type':file.type || 'application/octet-stream', 'X-Owner-Key':readOwnerKeys()[id] || '', 'X-Cover-Revision':String(revision.revision)}, body:file, signal });
        const data = await response.json();
        if (expired()) throw new Error('Cover upload timed out');
        if (response.status === 409) { sent = false; continue; }
        if (!response.ok) throw Object.assign(new Error(data.error || ''), { definitive:response.status >= 400 && response.status < 500 && response.status !== 408 });
        return;
      }
      throw Object.assign(new Error(t('public.coverFail')), { definitive:true });
    });
  } catch (error) {
    if (sent && !error.definitive) error.coverUnknown = true;
    throw error;
  }
  coverVersions[id] = Math.max(Date.now(), (coverVersions[id] || 0) + 1);
  noteCovers([{ id, hasCover:true }]);
}
const uploadCover = createCoverUploadQueue(sendCover);
async function changeCover(id, file) {
  if (!file) return;
  const message = $('public-detail-message'), version = detailVersion;
  try {
    await uploadCover(id, file);
    const book = shelf.books.find(entry => entry.id === id); if (book) book.hasCover = true;
    if (!detailIsCurrent(id, version)) return;
    const current = detailBook || book;
    if (current) current.hasCover = true;
    if ($('public-cover-box') && current) $('public-cover-box').innerHTML = coverHtml(current, ' large');
    if (message) message.textContent = t('public.coverSaved');
  } catch (error) { if (detailIsCurrent(id, version) && message) message.textContent = error.coverUnknown ? t('public.coverUnknown') : localError(error.message, 'public.coverFail'); }
}
// The answer is whether the book is gone; a no, or a failure told in `message`, leaves it as it is.
async function takeDown(id, message) {
  if (!await ask(t('public.removeConfirm'), t('ask.remove'))) return false;
  const key = readOwnerKeys()[id] || '';
  try {
    const { response, data } = await deletePublicBook(id, key); if (response.status === 404) void askBook(id);
    if (!response.ok) throw new Error(data.error || '');
    bookGone(id, true); forgetOwnerKey(id, key);
    if (!openBookId) loadPublicBooks();
    return true;
  } catch (error) { if (message) message.textContent = error.uncertain ? t('public.removeUnknown') : localError(error.message, 'public.removeFail'); return false; }
}
const reportedBooks = new Set();
async function reportBook(id) {
  const button = $('public-report'), version = detailVersion; button.disabled = true;
  let taken = false;
  try { taken = (await withPublicAttemptTimeout(signal => postCommunity(id, 'report', { visitor }, signal))).ok; } catch { /* told below */ }
  if (taken) reportedBooks.add(id);
  if (!detailIsCurrent(id, version)) return;
  // A button that rests lets go of the keyboard, which goes to its neighbour.
  button.disabled = taken; if (adrift() || document.activeElement === button) (taken ? $('public-link') : button)?.focus({ preventScroll:true });
  $('public-detail-message').textContent = t(taken ? 'public.bookReported' : 'person.reportFail');
}
function openShelfBook(event) {
  const target = event.target.closest?.('[data-book-id]') || event.target;
  const id = target.dataset?.bookId;
  if (!id || !BOOK_ID.test(id)) return;
  openPublicBook(id);
}
$('public-books')?.addEventListener('click', async event => {
  const removeId = event.target.dataset?.removeBook;
  if (removeId && BOOK_ID.test(removeId)) return void takeDown(removeId, $('public-message'));
  openShelfBook(event);
});
// A cover that cannot be shown leaves the drawn one underneath.
document.addEventListener?.('error', event => {
  if (event.target?.tagName !== 'IMG' || !event.target.closest('.cover')) return;
  // The picture may be gone for good, so the library is asked again.
  const id = /workbooks\/([0-9a-f]{32})\/cover/.exec(event.target.src)?.[1]; for (const item of lessons) if (id && item.publicId === id) delete item.hasCover;
  event.target.remove();
}, true);
$('public-ranking')?.addEventListener('click', openShelfBook);
$('public-comments')?.addEventListener('click', openShelfBook);
$('public-activity')?.addEventListener('click', openShelfBook);
$('public-search')?.addEventListener('input', () => { clearTimeout(shelfSearchTimer); ++publicRun; shelfPage = 1; shelfSearchTimer = setTimeout(loadPublicBooks, 200); });
$('public-sort')?.addEventListener('change', () => { clearTimeout(shelfSearchTimer); shelfPage = 1; loadPublicBooks(); });
$('public-prev')?.addEventListener('click', () => { if (shelfPage > 1) { shelfPage--; loadPublicBooks(); } });
$('public-next')?.addEventListener('click', () => { if (shelfPage * 24 < shelfTotal) { shelfPage++; loadPublicBooks(); } });
$('public-filters')?.addEventListener('click', event => {
  const button = event.target.closest?.('[data-category]'); if (!button) return;
  clearTimeout(shelfSearchTimer); shelfCategory = button.dataset.category; shelfPage = 1; renderFilters(); loadPublicBooks();
});
// Sharing a book with the library: a file uploaded here, or a book already on the shelf.
let sharing = false;
const shareSource = () => $('public-share-form')?.querySelector('[name="share-source"]:checked')?.value || 'file';
// A paper brings the licence its authors chose; for any other book the reader says which one it has.
const knownLicense = item => Boolean(item?.license) && item.license !== '請參考原文的授權標示';
function showShareSource() {
  const fromFile = shareSource() === 'file', known = !fromFile && knownLicense(lessons[Number($('public-share-lesson')?.value)]);
  if ($('public-share-license-field')) { $('public-share-license-field').hidden = known; $('public-share-license').required = !known; }
  if ($('public-share-file-field')) $('public-share-file-field').hidden = !fromFile;
  if ($('public-share-lesson-field')) $('public-share-lesson-field').hidden = fromFile;
}
function showShareFile() {
  const file = $('public-share-file')?.files?.[0], label = $('public-share-file-name');
  if (label) label.textContent = file ? file.name : t('import.drop');
  $('public-share-file-field')?.classList.toggle('chosen', Boolean(file));
}
function showShareCover() {
  const file = $('public-share-cover')?.files?.[0], label = $('public-share-cover-name');
  if (label) label.textContent = file ? file.name : t('share.coverHint');
}
function openShareDialog(index = null) {
  const dialog = $('share-dialog'), form = $('public-share-form'), select = $('public-share-lesson');
  if (!dialog?.showModal || !form || !select) return false;
  if (dialog.open) return true;
  // Closed by the browser's Back, it is still being sent.
  if (sharing) { dialog.showModal(); return true; }
  // Reset first: resetting the form afterwards would also reset the chosen book.
  form.reset();
  // Books from the library are already shared, unless the reader shares the one open now.
  const books = lessons.map((item, i) => ({ item, i })).filter(({ item, i }) => !item.notebook && (i === index || !BOOK_ID.test(item.publicId || '')));
  select.innerHTML = books.map(({ item, i }) => `<option value="${i}">${escapeHtml(item.title)}</option>`).join('');
  const preferred = Number.isInteger(index) ? index : books.findLast(({ item }) => item.custom)?.i;
  if (Number.isInteger(preferred) && books.some(({ i }) => i === preferred)) select.value = String(preferred);
  form.querySelector(`[name="share-source"][value="${Number.isInteger(index) ? 'shelf' : 'file'}"]`).checked = true;
  form.querySelector('[name="share-source"][value="shelf"]').disabled = !books.length;
  showShareSource(); showShareFile(); showShareCover();
  $('public-share-message').textContent = '';
  holdClock();
  dialog.showModal();
  (Number.isInteger(index) ? select : $('public-share-file'))?.focus?.();
  return true;
}
$('public-share')?.addEventListener('click', () => openShareDialog());
$('book-share')?.addEventListener('click', () => openShareDialog(Number($('preview-lesson').value)));
for (const id of ['public-share-cancel', 'public-share-close']) $(id)?.addEventListener('click', () => { if (!sharing) $('share-dialog').close(); });
$('share-dialog')?.addEventListener('cancel', event => { if (sharing) event.preventDefault(); });
$('public-share-form')?.addEventListener('change', event => {
  if (event.target.name === 'share-source' || event.target.id === 'public-share-lesson') showShareSource();
  if (event.target.id === 'public-share-file') showShareFile();
  if (event.target.id === 'public-share-cover') showShareCover();
});
const shareDrop = $('public-share-file-field');
for (const type of ['dragenter', 'dragover']) shareDrop?.addEventListener(type, event => { event.preventDefault(); shareDrop.classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) shareDrop?.addEventListener(type, () => shareDrop.classList.remove('dragging'));
shareDrop?.addEventListener('drop', event => {
  event.preventDefault();
  if (event.dataTransfer?.files?.length) { $('public-share-file').files = event.dataTransfer.files; showShareFile(); }
});
$('public-share-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  if (sharing) return;
  const fromFile = shareSource() === 'file', upload = fromFile ? $('public-share-file')?.files?.[0] : null;
  let item = fromFile ? null : lessons[Number($('public-share-lesson').value)];
  const message = $('public-share-message'), cover = $('public-share-cover')?.files?.[0];
  const category = event.target.querySelector('[name="share-category"]:checked')?.value || '', license = $('public-share-license')?.value || '';
  if (fromFile && !upload) { message.textContent = t('public.shareNoFile'); $('public-share-file')?.focus(); return; }
  if (!fromFile && !item) return;
  if (cover && cover.size > 2_000_000) { message.textContent = t('public.coverBig'); return; }
  const button = $('public-share-submit');
  let told = false; sharing = true; if (button) button.disabled = true;
  try {
    if (upload) {
      // The uploaded book also goes on the sharer's own shelf.
      message.textContent = t('import.reading');
      try { ({ item } = await readLessonFile(upload)); }
      catch (error) { message.textContent = fileErrorMessage(error); return; }
      message.textContent = '';
      if (!saveCustom(item, 'public-share-message', false)) { if (!message.textContent) message.textContent = t('import.cancelled'); return; }
    }
    message.textContent = t('share.uploading');
    let data, canUnpublish;
    try { ({ data, canUnpublish } = await publishLesson(item, category, knownLicense(item) ? '' : license)); }
    catch (error) { message.textContent = error.refused ? error.message : error.publicationId ? t('hint.publishUnknown', { id:error.publicationId }) : t('hint.publishFail', { error:localError(error.message, 'public.loadFail') }); return; }
    let note = t(canUnpublish ? 'public.shared' : 'notice.keyFail', { key:data.ownerKey });
    if (cover) { try { await uploadCover(data.id, cover); } catch (error) { note += ` ${error.coverUnknown ? t('public.coverUnknown') : localError(error.message, 'public.coverFail')}`; } }
    sharing = false; told = true;
    // Whoever has closed the window is somewhere else by now, and only told. A key that could not be kept has to be written down.
    if (!$('share-dialog').open) { if (canUnpublish) announce(note, 8000); else tell(note); return; }
    $('share-dialog').close();
    // The new book opens in the library, where everyone will find it.
    showView('public'); currentView = 'public';
    await openPublicBook(data.id);
    if ($('public-detail-message')) $('public-detail-message').textContent = note; else $('public-message').textContent = note;
  } finally { sharing = false; if (button) button.disabled = false; if (!told && !$('share-dialog').open) announce(message.textContent, 12000); }
});
function readOwnerKeys() {
  try { const value = JSON.parse(storage?.getItem('lingtype-published-keys') || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
// A book shared from the shelf and its page in the library are one book. It keeps its own id, and with it its progress.
// Others then see the title of the public book, never a name given to it here.
function linkShared(item, id, category = '') {
  if (!item?.custom || BOOK_ID.test(item.publicId || '')) return;
  item.publicId = id; if (category) item.category = category;
  keepShared();
}
// The library no longer has a book. The reader's own is only here from now on, and can be shared again. One borrowed
// can still be read, and stays among the borrowed ones: somebody else shared it, so it is not offered for sharing,
// and nothing leads to it or asks for its cover any more.
function bookGone(id, own = Boolean(readOwnerKeys()[id])) {
  if (wholeBook?.id === id) wholeBook = null;
  shelf.books = shelf.books.filter(book => book.id !== id); shelf.path = shelf.path.filter(book => book.id !== id);
  if (carried.bookId === id) carried.bookId = null;
  const items = lessons.filter(item => item.custom && item.publicId === id && (own || !item.gone));
  for (const item of items) { delete item.hasCover; delete item.gone; if (own) delete item.publicId; else item.gone = true; }
  if (items.length) { keepShared(); paintCovers(items); }
  if (currentView === 'world') renderMyShelf();
}
// Only the library itself, answering that it does not have the book, says so; without an answer everything stays as it is.
async function askBook(id) {
  try {
    const { response, data } = await withPublicAttemptTimeout(async signal => { const response = await fetch(`/api/workbooks/${id}/community`, { signal }); return { response, data:await response.json() }; });
    if (response.status === 404) bookGone(id); else if (response.ok) noteCovers([{ id, hasCover:data.hasCover === true }]); else return false;
    return true;
  } catch { return false; }
}
function keepShared() {
  if (!persistLibrary()) reportStorageError();
  const selected = lessonSelect.value; updateLessonOptions(); lessonSelect.value = selected;
  const shown = lessons[Number($('preview-lesson')?.value)]; if (shown) showSharing(shown);
  if ($('share-quote')) $('share-quote').hidden = !publicIdOf(lesson());
}
function forgetOwnerKey(id, usedKey) {
  // Other publications may have completed while the delete was in flight.
  const current = readOwnerKeys();
  if (current[id] !== usedKey) return;
  delete current[id];
  try { storage.setItem('lingtype-published-keys', JSON.stringify(current)); } catch { /* already removed remotely */ }
}
async function deletePublicBook(id, key) {
  try {
    return await withPublicAttemptTimeout(async signal => {
      const response = await fetch(`/api/workbooks/${id}`, { method:'DELETE', headers:{'X-Owner-Key':key}, signal });
      return { response, data:await response.json() };
    });
  } catch { throw Object.assign(new Error('Removal response was not confirmed'), { uncertain:true }); }
}
$('unpublish-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const message = $('unpublish-message');
  const match = $('unpublish-id').value.trim().match(/(?:^|#book-|\/book\/)([0-9a-f]{32})\/?$/);
  if (!match) { message.textContent = t('public.invalidId'); return; }
  if (!await ask(t('public.removeConfirm'), t('ask.remove'))) return;
  try {
    const ownerKeys = readOwnerKeys(), key = $('unpublish-key').value.trim() || ownerKeys[match[1]] || '';
    const { response, data } = await deletePublicBook(match[1], key); if (response.status === 404) void askBook(match[1]);
    if (!response.ok) throw new Error(data.error || '');
    bookGone(match[1], true); forgetOwnerKey(match[1], key);
    $('unpublish-key').value = ''; message.textContent = t('public.removed'); loadPublicBooks();
  } catch (error) { message.textContent = error.uncertain ? t('public.removeUnknown') : localError(error.message, 'public.removeFail'); }
});
// My bookshelf, each book's page, and reading from anywhere in a book.
function bookCover(item, size = '') {
  return coverHtml({ of:item, id:item.publicId || item.id, title:item.title, category:item.category || '', hasCover:item.hasCover === true && Boolean(publicIdOf(item)) }, size);
}
// Whether a book has a cover picture is kept with it, as the library last said, so that no missing picture is asked for.
function noteCovers(books) {
  const has = new Map(books.map(book => [book.id, book.hasCover])), changed = lessons.filter(item => item.custom && has.has(item.publicId) && (item.gone || item.hasCover !== has.get(item.publicId)));
  if (!changed.length) return;
  for (const item of changed) { item.hasCover = has.get(item.publicId); delete item.gone; }
  persistLibrary(); paintCovers(changed);
}
function paintCovers(items) {
  for (const item of items) {
    const index = lessons.indexOf(item), slots = [...document.querySelectorAll?.(`#shelf-books .cover-button[data-lesson="${index}"]`) || []];
    if (document.querySelector?.(`#shelf-continue [data-continue="${index}"]`)) slots.push(document.querySelector('#shelf-continue .continue-cover'));
    for (const slot of slots) if (slot) slot.innerHTML = bookCover(item);
  }
}
// Once on each visit the library is asked about the reader's own books in it, which may have been taken down elsewhere,
// and about a few of those put on the shelf before their cover was noted.
const askedBooks = new Set();
async function askBooks() {
  const owners = readOwnerKeys(), shared = lessons.filter(item => item.custom && publicIdOf(item)), others = shared.filter(item => !owners[item.publicId] && typeof item.hasCover !== 'boolean').slice(0, 20);
  for (const { publicId:id } of [...shared.filter(item => owners[item.publicId]), ...others]) {
    if (!id || askedBooks.has(id)) continue;
    askedBooks.add(id);
    if (!await askBook(id)) { askedBooks.delete(id); return; }
  }
}
// A section lists its paragraphs a page at a time, starting with the page to continue from.
const TOC_PAGE = 200;
function tocParts(item, section, entry, target, from = null, first = section.first || 0) {
  const parts = passageParts(section.source), read = new Set(entry?.read?.[section.value] || []);
  const start = Number.isInteger(from) ? Math.max(0, Math.min(from, parts.length - 1)) : target?.section === section.value ? Math.floor(target.index / TOC_PAGE) * TOC_PAGE : 0;
  const end = Math.min(parts.length, start + TOC_PAGE);
  const page = to => `<li><button type="button" class="btn-quiet toc-more" data-toc-section="${section.value}" data-toc-from="${to}">${escapeHtml(t('book.showParts', { from:first + to + 1, to:first + Math.min(parts.length, to + TOC_PAGE) }))}</button></li>`;
  const rows = parts.slice(start, end).map((part, offset) => {
    const index = start + offset, state = target?.section === section.value && target.index === index ? 'here' : read.has(index) ? 'read' : '';
    return `<li><button type="button" class="toc-part${state ? ` ${state}` : ''}" data-section="${section.value}" data-index="${index}"><span class="toc-n">${first + index + 1}</span><span class="toc-text">${escapeHtml(plainText(part, item.formulas))}</span>${state ? `<span class="toc-state">${escapeHtml(t(state === 'here' ? 'book.here' : 'book.read'))}</span>` : ''}</button></li>`;
  });
  return [start > 0 ? page(Math.max(0, start - TOC_PAGE)) : '', ...rows, end < parts.length ? page(end) : ''].join('');
}
function placeText(item, target) {
  const place = chapterPlace(item, target.section, target.index);
  return place ? [place.single ? '' : place.title, unitText(place.unit, place.n)].filter(Boolean).join(' · ') : '';
}
function chapterLists(item, chapter, entry, target) {
  return chapter.parts.map(part => `<ol class="toc-parts">${tocParts(item, part, entry, target)}</ol>`).join('');
}
const leaves = createLeaves({ get:$, t, plain:(text, item) => plainText(text, item.formulas) });
for (const slot of globalThis.document?.querySelectorAll?.('[data-picture]') || []) slot.innerHTML = picture(slot.dataset.picture);
function showSharing(item) {
  if ($('book-share')) $('book-share').hidden = Boolean(item.notebook) || BOOK_ID.test(item.publicId || '');
  if ($('book-link')) $('book-link').hidden = !publicIdOf(item);
}
function renderBookPage(item) {
  if (!item || !$('lesson-preview')) return;
  const entry = readReading(storage)[item.id], progress = bookProgress(item, entry), target = nextUnread(item, entry), sections = readingSections(item);
  if ($('book-cover')) $('book-cover').innerHTML = bookCover(item, ' large');
  if ($('book-eyebrow')) $('book-eyebrow').textContent = [t('book.language'), categoryName(item.category || ''), levelName(item), bridge.text(item), item.edited ? t('lessonEdit.edited') : ''].filter(Boolean).join(' · ');
  if ($('choose-heading')) $('choose-heading').textContent = item.title;
  const meta = $('book-meta'), authors = (item.authors || []).filter(Boolean);
  if (meta) {
    meta.textContent = [authors.slice(0, 3).join(', ') + (authors.length > 3 ? ', …' : ''), localText(item.source), localText(item.license)].filter(Boolean).join(' · ');
    if (/^https?:\/\/[^\s]+$/.test(item.sourceUrl || '')) {
      const link = document.createElement('a'); link.href = item.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = t('source.link');
      meta.append(...(meta.textContent ? [document.createTextNode(' · ')] : []), link);
    }
    meta.hidden = !meta.textContent;
  }
  if ($('book-progress')) $('book-progress').value = progress.percent;
  if ($('book-progress-text')) $('book-progress-text').textContent = t(bookUnit(item) === 'sentence' ? 'book.progressSentence' : 'book.progress', progress);
  if ($('book-where')) $('book-where').textContent = !entry ? t('book.notStarted') : target ? t('book.next', { place:placeText(item, target) }) : t('book.finished');
  const startLabel = $('preview-start-label') || $('preview-start');
  if (startLabel) startLabel.textContent = t(!entry ? 'book.start' : target ? 'book.continue' : 'book.again');
  leaves.lay(item, target, Boolean(entry), $('lesson-chooser')?.hidden !== false || currentView !== 'practice');
  // Books that came from the library are already shared.
  showSharing(item);
  if ($('book-link-message')) $('book-link-message').textContent = '';
  if ($('book-manage')) $('book-manage').hidden = !item.custom;
  const words = $('book-words');
  if (words) { words.hidden = !item.words?.length || Boolean(item.notebook); words.textContent = t('book.words', { n:item.words?.length || 0 }); }
  const chapters = readingChapters(item);
  const open = Math.max(0, chapters.findIndex(chapter => chapter.parts.some(part => part.value === target?.section)));
  $('lesson-preview').innerHTML = chapters.length === 1 ? chapterLists(item, chapters[0], entry, target) : chapters.map((chapter, index) => {
    const read = chapter.parts.reduce((sum, part) => sum + (entry?.read?.[part.value] || []).filter(n => n < part.count).length, 0);
    return `<details class="toc-section" data-chapter="${index}"${index === open ? ' open' : ''}><summary><span class="toc-title">${escapeHtml(chapter.title)}</span><span class="toc-count${read === chapter.count ? ' done' : ''}">${read}／${chapter.count}</span></summary>${index === open ? chapterLists(item, chapter, entry, target) : ''}</details>`;
  }).join('');
}
function selectBook(index) {
  lessonSelect.value = String(index); leftPage = null;
  if (activeSettings?.id === 'notebook' && !notebook.length && !lesson().notebook) syncNotebookLesson();
  updateSections(); pickerPage = 0;
}
function showReader() {
  showView('practice'); currentView = 'practice'; trail.to('practice');
  // The first letter needs no press on the text before it.
  if (!finished && !paused) $('typing')?.focus({ preventScroll:true });
  askKeys(!finished && !paused && Boolean(globalThis.matchMedia?.('(hover:none) and (pointer:coarse)').matches));
}
// A phone may give the text focus without opening its keyboard: until a letter comes, the prompt stays.
function askKeys(on) { if (document.documentElement?.dataset) { if (on) document.documentElement.dataset.askKeys = 'true'; else delete document.documentElement.dataset.askKeys; } }
function openBook(index) {
  if (!lessons[index] || lessonPreview?.open(index) === false) return;
  // The page was still out of sight when it was opened, so its cover takes the focus now.
  showReader(); if (adrift()) $('book-open')?.focus({ preventScroll:true });
}
// The paragraph from which a paragraph is opened: itself, or where the text began in which it stands half typed.
function openedFrom(item, section, part) { const source = readingSections(item).find(one => one.value === section)?.source || ''; return draftStart(storage, item.id, section, part, source, partOffsets(source)) ?? part; }
// Read one section of a book from one of its paragraphs to the section's end.
function startReading(index, section, part, restore = true, passage = null) {
  if (restore && !passage && lessons[index] && saveProgress()) part = openedFrom(lessons[index], section, part);
  passage ??= part > 0 ? 'from' : 'full'; carried = { bookId:null, at:0, of:0 };
  if (!lessons[index] || !saveProgress()) return false;
  guestOf = null; selectBook(index); mode = 'article';
  const sectionSelect = $('section-mode');
  sectionSelect.value = [...sectionSelect.options].some(option => option.value === section) ? section : sectionSelect.value;
  $('passage-mode').value = passage;
  loadPractice(restore, null, null, part > 0 || passage === 'random' ? part : null);
  lessonPreview?.close(); showReader();
  if (paused) resumePractice(); else $('typing')?.focus();
  return true;
}
// The book lies open here at an earlier page than it has been read to at a table: it is turned to the page that comes next,
// or the page left behind would be saved as the reader's place again. What was typed of a page now read is put away, for any
// other page (a part of the week, the whole text) it is kept. `before` is where the reader was until then.
function turnPageTo(item, before) {
  const { section, passage, start } = before?.scope || {}, scope = { from:`from:${start}`, random:`part:${start}` }[passage] || null;
  if (passage && readReading(storage)[item.id]?.read[before.section]?.includes(before.at)) clearSnapshot(storage, snapshotKey(item.id, 'article', section, passage, scope));
  if (guestOf?.id === item.id) guestOf = null; if (leftPage?.id === item.id) leftPage = null;
  if (activeSettings?.id !== item.id || mode !== 'article') return;
  const next = nextUnread(item, readReading(storage)[item.id]); if (!next || readingTracked && activeSettings.section === next.section && readerPart() === next.index) return;
  // With the storage full, what is typed here is only on this page: it stays open, beside the reader's place.
  const entry = readReading(storage)[item.id]; if (input && !finished && !entry?.read[activeSettings.section]?.includes(readerPart()) && !saveDraft()) { guestOf = { ...entry, id:item.id }; setHint('hint.saveFail'); return; }
  const from = openedFrom(item, next.section, next.index); activeKey = ''; $('section-mode').value = next.section; $('passage-mode').value = from ? 'from' : 'full'; loadPractice(true, null, null, from || null);
  try { storage?.setItem('lingtype-last-practice', JSON.stringify(activeSettings)); } catch { /* storage is off; the page holds until the browser is closed */ }
}
// A book's main button: the reading already open carries on; otherwise the
// passage left unfinished, then the next unread paragraph.
function continueReading(index) {
  const item = lessons[index]; if (!item) return false;
  // A book only loaded as one whole text, with nothing typed yet, keeps no bookmark: it starts at its next paragraph instead.
  // So does one opened again at a page that has been read to its end.
  const entry = readReading(storage)[item.id], untouched = mode === 'article' && !input && (!readingTracked || entry?.read[activeSettings?.section]?.includes(readerPart()) && nextUnread(item, entry));
  // And the button stands under the reader's own page, so a page opened aside (a part of the week, a friend's) makes way for it.
  const aside = guestOf?.id === item.id && nextUnread(item, entry);
  if (activeSettings?.id === item.id && !finished && !untouched && !aside) { lessonPreview?.close(); return true; }
  const place = entry && placeInBook(item) || nextUnread(item, entry); if (place) return startReading(index, place.section, place.index, true, place.passage);
  return startReading(index, readingSections(item)[0].value, 0, false);
}
// The cat's corner of the shelf: today's reading, the next present, and what it wears.
function renderCompanionCard() {
  const card = $('companion-card'); if (!card) return;
  const companion = readCompanion(storage), summary = activitySummary(readActivity(storage));
  const minutes = Math.floor(summary.today.ms / 60000), met = summary.today.ms >= companion.goal * 60000;
  const hello = met ? 'cat.goalDone' : summary.active ? 'cat.helloToday' : companion.chars ? 'cat.helloBack' : 'cat.helloNew';
  const name = present => t(`cat.present.${present.id}`), number = value => value.toLocaleString(dateLocale[language.value]);
  const option = (id, label, note, locked) => `<button type="button" class="wear" data-wear="${id}" aria-pressed="${companion.worn === id}"${locked ? ' disabled' : ''}><b>${escapeHtml(label)}</b>${note ? `<small>${escapeHtml(note)}</small>` : ''}</button>`;
  card.innerHTML = `<div class="companion-top"><p class="companion-hello">${escapeHtml(t(hello, { name:petName() }))}</p><button type="button" class="btn" data-pet>${escapeHtml(t('cat.pet', { name:petName() }))}</button><button type="button" class="btn" data-shop>${escapeHtml(t('shop.otherPet'))}</button></div>
<div class="companion-goal"><progress max="${companion.goal * 60000}" value="${Math.min(summary.today.ms, companion.goal * 60000)}" aria-label="${escapeHtml(t('cat.goal'))}"></progress><span>${escapeHtml([t('cat.today', { n:minutes, goal:companion.goal }), summary.streak ? t('cat.streak', { n:summary.streak }) : ''].filter(Boolean).join(' · '))}</span><label class="chip-select"><span class="sr-only">${escapeHtml(t('cat.goal'))}</span><select id="companion-goal">${goals.map(goal => `<option value="${goal}"${goal === companion.goal ? ' selected' : ''}>${escapeHtml(`${t('cat.goal')} ${t('cat.minutes', { n:goal })}`)}</option>`).join('')}</select></label></div>
<div class="wardrobe" role="group" aria-label="${escapeHtml(t('cat.wardrobe', { name:petName() }))}">${option('', t('cat.none'), '', false)}${presents.map(present => { const locked = present.at > companion.chars; return option(present.id, name(present), locked ? t('cat.left', { n:number(present.at - companion.chars) }) : '', locked); }).join('')}</div>`;
}
$('companion-card')?.addEventListener('click', event => {
  const wear = event.target.closest?.('[data-wear]')?.dataset.wear;
  if (event.target.closest?.('[data-pet]')) { atmosphere.pet(); return; }
  if (event.target.closest?.('[data-shop]')) { $('nav-shop').click(); return; }
  if (wear === undefined) return;
  kept(saveCompanion(storage, { ...readCompanion(storage), worn:wear })); atmosphere.dress(readCompanion(storage).worn); tidied(); renderCompanionCard();
  document.querySelector(`#companion-card [data-wear="${wear}"]`)?.focus();
});
$('companion-card')?.addEventListener('change', event => {
  if (event.target.id !== 'companion-goal') return;
  kept(saveCompanion(storage, { ...readCompanion(storage), goal:Number(event.target.value) })); renderCompanionCard();
  $('companion-goal')?.focus();
});
function todayShare() {
  const summary = activitySummary(readActivity(storage)), goal = readCompanion(storage).goal;
  return { goal, minutes:Math.floor(summary.today.ms / 60000), share:Math.min(1, summary.today.ms / (goal * 60000)), active:summary.today.ms > 0 };
}
// Where a first night begins, for a reader with no book open yet.
// For a relay without a public book in hand: one that is not too hard, or else the one of the house.
const firstNight = () => shelf.books.find(book => book.title === 'The Wonderful Wizard of Oz') || shelf.books.find(book => hasPeople(book.title));
let shownBook = [0, null], shownDay = '', freshTimer;
function renderHome(count, recent) {
  if (!$('view-world')) return;
  shownBook = [count, recent]; shownDay = `${dayKey()} ${dueWords(notebook).length}`; stayFresh();
  const due = dueWords(notebook).length;
  const taken = lessons.find(item => item.id === chosen); if (taken) recent = taken; recentBook = recent?.id || null;
  const next = recent || nextTale(), unread = !recent && !readCompanion(storage).chars && !Object.values(readReading(storage)).some(entry => Object.keys(entry.read).length);
  if ($('look-name')) $('look-name').value = readerName();
  home.paint({ entries:notebook, ...todayShare(), due, books:count, title:next?.title || '', first:unread });
}
// A house left open goes on to the next day by itself: the fire is lit anew and words fall due. It looks when the tab is seen again
// and when the next of the two comes. A computer that has slept wakes with its clocks behind, so it looks now and then as well.
function stayFresh() {
  clearTimeout(freshTimer); if (globalThis.document?.hidden || currentView !== 'world') return;
  const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime(), next = Math.min(midnight, nextReviewTime(notebook) ?? Infinity);
  freshTimer = setTimeout(freshen, Math.min(900000, Math.max(0, next - now.getTime()) + 500)); freshTimer.unref?.();
}
function freshen() { if (!globalThis.document?.hidden && currentView === 'world' && shownDay !== `${dayKey()} ${dueWords(notebook).length}`) renderHome(...shownBook); else stayFresh(); }
globalThis.document?.addEventListener?.('visibilitychange', freshen); globalThis.addEventListener?.('focus', freshen);
// What the board asks for today: some reading, and the words about to be forgotten.
function questsHtml() {
  const { goal, minutes, share, active } = todayShare(), due = dueWords(notebook).length, next = nextReviewTime(notebook);
  const quest = (title, note, done, action, label) => `<li class="quest"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(note)}</p>${done ? `<span class="stamp">${escapeHtml(t('board.done'))}</span>` : action ? `<button type="button" class="btn" data-quest="${action}">${escapeHtml(label)}</button>` : ''}</li>`;
  return quest(t('board.read', { goal }), !minutes && active ? t('board.readLittle') : t('board.readNote', { n:minutes }), share >= 1, 'read', t('board.go'))
    + (due ? quest(t('board.light', { n:due }), t('notebook.reviewHelp'), false, 'light', t('board.goLight'))
      : notebook.length ? quest(t('board.lit'), next ? t('board.litNote', { date:new Intl.DateTimeFormat(dateLocale[language.value], { dateStyle:'medium' }).format(new Date(next)) }) : '', true)
      : quest(t('board.lit'), t('board.noWords'), false, 'read', t('board.go')))
    + (margin.week.now ? quest(t('week.title'), margin.week.text(true), margin.week.next() === null, 'week', t('week.go')) : '');
}
function renderMyShelf() {
  if (currentView === 'cat') renderCompanionCard();
  const list = $('shelf-books'); if (!list) return;
  const reading = readReading(storage);
  // Books being read come first, the latest on top; then the reader's own books, newest first; then the samples.
  const books = lessons.map((item, index) => ({ item, index, entry:reading[item.id] })).filter(book => !book.item.notebook);
  const rank = book => book.entry ? 0 : book.item.custom ? 1 : 2;
  books.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? b.entry.time.localeCompare(a.entry.time) : rank(a) === 1 ? b.index - a.index : a.index - b.index));
  if ($('shelf-count')) $('shelf-count').textContent = String(books.length);
  // The reader's own books stand first; those from the library and the short texts of the house have shelves of their own.
  const owners = readOwnerKeys(), shelfOf = item => !item.custom ? 'samples' : item.publicId && !owners[item.publicId] ? 'borrowed' : 'own';
  const onShelf = ({ item, index, entry }) => {
    const progress = bookProgress(item, entry);
    const status = !entry ? t('shelf.unread') : nextUnread(item, entry) ? t('shelf.progress', { n:progress.percent }) : t('shelf.finished');
    return `<li class="shelf-book"><button class="cover-button" type="button" data-lesson="${index}" tabindex="-1" aria-hidden="true">${bookCover(item)}</button><h3><button class="book" type="button" data-lesson="${index}">${escapeHtml(item.title)}</button></h3><p class="book-meta">${escapeHtml([levelName(item), bridge.text(item), categoryName(item.category || ''), status].filter(Boolean).join(' · '))}</p><progress max="100" value="${progress.percent}" aria-label="${escapeHtml(t('book.progressLabel'))}"></progress></li>`;
  };
  // An empty place on the first shelf waits for the next book of one's own.
  const space = `<li class="shelf-book"><button id="shelf-import" class="shelf-space" type="button">${escapeHtml(t('shelf.import'))}</button></li>`;
  // Whoever has no books yet finds the short stories first.
  list.innerHTML = (lessons.some(item => item.custom) ? ['own', 'borrowed', 'samples'] : ['samples', 'own']).map(name => {
    const row = books.filter(book => shelfOf(book.item) === name).sort((a, b) => name === 'samples' ? STORIES.indexOf(a.item.id) - STORIES.indexOf(b.item.id) : 0).map(onShelf).join('') + (name === 'own' ? space : '');
    return row && `<li class="shelf-group"><h2>${escapeHtml(t(`shelf.${name}`))}</h2><ul class="shelf-row">${row}</ul></li>`;
  }).join('');
  void askBooks();
  const box = $('shelf-continue'); if (!box) return;
  const recent = books.find(book => book.entry && nextUnread(book.item, book.entry));
  renderHome(books.length, recent?.item); bridge.paint();
  const onward = recent ? null : nextTale(); box.hidden = !recent && !bridge.has(onward?.id);
  box.innerHTML = recent ? `<div class="continue-cover" aria-hidden="true">${bookCover(recent.item)}</div><div class="continue-info"><p class="eyebrow">${escapeHtml(t('shelf.continue'))}</p><h2>${escapeHtml(recent.item.title)}</h2><p class="muted">${escapeHtml(t('book.next', { place:placeText(recent.item, nextUnread(recent.item, recent.entry)) }))}</p><progress max="100" value="${bookProgress(recent.item, recent.entry).percent}" aria-label="${escapeHtml(t('book.progressLabel'))}"></progress></div><button class="btn primary" type="button" data-continue="${recent.index}">${escapeHtml(t('book.continue'))}</button>` : box.hidden ? '' : bridge.card(onward, coverHtml(onward));
}
// A link or typed address can open a shared book or any page, including the reader.
function openAddress(hash) {
  const match = /^book-([0-9a-f]{32})$/.exec(hash);
  const friend = /^home-([a-z0-9]{8})$/.exec(hash);
  if (match) openPublicBook(match[1]);
  else if (friend) { goWorld(); home.call(friend[1]); }
  else if (tableOf(hash)) { goWorld(); trail.to('world'); tables.visit(tableOf(hash)); }
  else if (['world', 'cat', 'shop', 'public', 'shelf', 'notebook', 'history', 'practice', 'import'].includes(hash) && hash !== currentView) { showView(hash); enterView(hash); }
}
// To jump to the page is no step away from the house.
globalThis.document?.querySelector?.('.skip-link')?.addEventListener('click', event => { event.preventDefault(); $('main-content').focus(); });
// Outside a page lies the world: a click there goes back to it.
// A click on the world beside a page puts the page away: one that began there, not the end of a double click or of selecting text.
let pressed = null; globalThis.document?.addEventListener?.('pointerdown', event => { pressed = event.target; if ($('more-menu')?.open && !event.target.closest?.('#more-menu')) $('more-menu').open = false; }, true);
// The second half of a double click is not meant for what the first half opened, nor to shut it again.
let clicked = null; globalThis.document?.addEventListener?.('click', event => {
  const on = event.target.closest?.('dialog,#world-ring,#wardrobe,#public-detail,#lesson-chooser,#result,main>.view') || null;
  if (event.detail < 2) clicked = on; else if (on !== clicked || event.target.closest?.('#carried,#book-contents')) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
// In a low window the bar comes back as soon as the text is pressed and moves it from under the pointer: the click is still for the text.
globalThis.document?.addEventListener?.('click', event => { if (event.detail === 1 && pressed?.isConnected && pressed.closest?.('#typing-stage') && !event.target.closest?.('#typing-stage') && !globalThis.getSelection?.().toString()) pressed.click?.(); });
globalThis.document?.addEventListener?.('click', event => { if (event.detail < 2 && pressed === event.target && currentView !== 'world' && !atmosphere.reading() && [document.documentElement, document.body, $('main-content')].includes(event.target)) goWorld(); });
$('brand')?.addEventListener('click', event => { event.preventDefault(); goWorld(); });
let lastPractice;
try { lastPractice = JSON.parse(storage?.getItem('lingtype-last-practice') || 'null'); } catch { lastPractice = null; }
const lastIndex = lastPractice ? lessons.findIndex(item => item.id === lastPractice.id) : -1;
const lastWordScope = typeof lastPractice?.wordScope === 'string' && /^(?:retry|due):\d+:\d+:\d+$/.test(lastPractice.wordScope) ? lastPractice.wordScope : null;
if (lastIndex >= 0) {
  lessonSelect.value = String(lastIndex);
  const lastKey = snapshotKey(lastPractice.id, 'word', lastPractice.section || 'all', lastPractice.passage || 'full', lastWordScope);
  const savedWords = readSnapshot(storage, lastKey)?.retryWords;
  mode = lastPractice.mode === 'word' && (lessons[lastIndex].words?.length || savedWords?.length) ? 'word' : 'article';
}
updateSections();
if (lastIndex >= 0) { $('section-mode').value = lastPractice.section || 'all'; $('passage-mode').value = lastPractice.passage || 'full'; }
loadPractice(true, null, null, mode === 'article' && Number.isInteger(lastPractice?.passageIndex) ? lastPractice.passageIndex : null, mode === 'word' ? lastWordScope : null);
if (lastPractice?.aside === true && lastIndex >= 0) { const own = readReading(storage)[lastPractice.id]; if (own) guestOf = { ...own, id:lastPractice.id }; }
if ($('lesson-chooser')) {
  lessonPreview = setupLessonPreview({ select:$('preview-lesson'), start:$('preview-start'), back:$('preview-back'), preview:$('lesson-preview'), chooser:$('lesson-chooser'), practice:$('practice-content'), returnFocus:$('choose-lesson') }, () => lessons, index => { if (continueReading(index) !== false) showReader(); },
    // Opening a book's page pauses the reading in progress; it is kept as it is.
    () => { holdClock(); return saveProgress(); }, () => document.createElement('option'), lessonLabel,
    { render:renderBookPage, onBack:() => $('nav-shelf')?.click(), focus:$('book-open') || $('preview-start') });
  $('preview-night')?.addEventListener('click', () => { nightBook = lessons[Number($('preview-lesson').value)]?.id; atmosphere.night(); $('preview-start').click(); });
  $('preview-out')?.addEventListener('click', () => takeAlong(Number($('preview-lesson').value)));
  $('book-here')?.addEventListener('click', () => { const place = leaves.place; if (place) startReading(Number($('preview-lesson').value), place.section, place.index); });
  // From the text one looks something up, so the book is open at its contents.
  $('choose-lesson').addEventListener('click', () => { if (lessonPreview.open(Number(lessonSelect.value)) !== false) leaves.show('contents'); });
  lessonPreview.open(Number(lessonSelect.value), false, false);
}
// The scene and its sound follow the reader itself, however it is opened or left.
function syncReading() { if ($('view-practice')?.hidden !== false) atmosphere.dawn(); atmosphere.setReading($('view-practice')?.hidden === false && $('lesson-chooser')?.hidden !== false); if (atmosphere.reading()) { night.enter(); tellMeaning(); } else { atmosphere.hush(); home.light(); } home.changed(); }
if (globalThis.MutationObserver) {
  const observer = new MutationObserver(syncReading);
  for (const id of ['view-practice', 'lesson-chooser']) if ($(id)) observer.observe($(id), { attributes:true, attributeFilter:['hidden'] });
  // Whatever opens or shuts is a step for the Back button.
  const steps = new MutationObserver(() => trail.soon());
  for (const node of [...['view-world', 'view-import', 'view-practice', 'lesson-chooser', 'public-detail', 'nav-world', 'world-ring', 'together'].map($), ...document.querySelectorAll('dialog')]) if (node) steps.observe(node, { attributes:true, attributeFilter:['hidden', 'open'] });
}
syncReading();
// The welcome is said again once it is known that nothing can be drawn.
atmosphere.world()?.then(made => { if (!made) home.changed(); });
$('lesson-preview')?.addEventListener('click', event => {
  const more = event.target.closest?.('[data-toc-from]');
  if (more) {
    const item = lessons[Number($('preview-lesson').value)], entry = readReading(storage)[item?.id];
    const section = readingChapters(item).flatMap(chapter => chapter.parts).find(candidate => candidate.value === more.dataset.tocSection), list = more.closest('.toc-parts');
    if (section && list) { list.innerHTML = tocParts(item, section, entry, nextUnread(item, entry), Number(more.dataset.tocFrom)); list.querySelector('.toc-part')?.focus(); }
    return;
  }
  const part = event.target.closest?.('[data-index]');
  if (part) startReading(Number($('preview-lesson').value), part.dataset.section, Number(part.dataset.index));
});
// A section's paragraphs are listed when it is opened, so a long book's page stays light.
$('lesson-preview')?.addEventListener('toggle', event => {
  const section = event.target;
  if (!section.open || section.querySelector?.('.toc-parts')) return;
  const item = lessons[Number($('preview-lesson').value)];
  const entry = readReading(storage)[item?.id], chapter = readingChapters(item)[Number(section.dataset?.chapter)];
  if (chapter) section.insertAdjacentHTML('beforeend', chapterLists(item, chapter, entry, nextUnread(item, entry)));
}, true);
// The reader's own books can be renamed and removed from their page; the samples cannot.
const bookOnPage = () => lessons[Number($('preview-lesson')?.value)];
$('book-delete')?.addEventListener('click', async () => {
  if (await deleteBook(bookOnPage(), $('book-delete'))) $('nav-shelf')?.click();
});
$('book-rename')?.addEventListener('click', () => {
  const item = bookOnPage(), dialog = $('rename-dialog');
  if (!item?.custom || !dialog?.showModal) return;
  closeMenu();
  $('rename-input').value = item.title; $('rename-error').textContent = '';
  dialog.showModal(); $('rename-input').select();
});
$('rename-cancel')?.addEventListener('click', () => $('rename-dialog').close());
$('rename-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const item = bookOnPage(), title = $('rename-input').value.replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!title) { $('rename-error').textContent = t('book.titleEmpty'); $('rename-input').focus(); return; }
  if (!item?.custom) { $('rename-dialog').close(); return; }
  const previous = item.title;
  item.title = title;
  if (!persistLibrary()) { item.title = previous; $('rename-error').textContent = t('notice.storageFail'); return; }
  $('rename-dialog').close();
  // The list keeps its order, so the open practice stays selected after the labels change.
  const index = lessons.indexOf(item), selected = lessonSelect.value;
  updateLessonOptions(); lessonSelect.value = selected;
  lessonPreview?.open(index, true, false);
  renderReaderHeading(); renderMyShelf();
});
$('book-restart')?.addEventListener('click', () => {
  const index = Number($('preview-lesson').value), first = readingSections(lessons[index])[0];
  if (first) startReading(index, first.value, 0, false);
});
$('book-words')?.addEventListener('click', () => {
  const index = Number($('preview-lesson').value);
  if (!lessons[index]?.words?.length || !saveProgress()) return;
  selectBook(index); mode = 'word'; $('passage-mode').value = 'full'; loadPractice();
  lessonPreview?.close(); showReader();
  if (paused) resumePractice(); else $('typing')?.focus();
});
$('book-cover')?.addEventListener('error', event => { if (event.target?.tagName === 'IMG') event.target.remove(); }, true);
for (const id of ['shelf-books', 'shelf-continue']) $(id)?.addEventListener('error', event => { if (event.target?.tagName === 'IMG') event.target.remove(); }, true);
$('shelf-books')?.addEventListener('click', event => {
  const book = event.target.closest?.('[data-lesson]'), from = place(book?.querySelector?.('.cover'));
  if (book) { openBook(Number(book.dataset.lesson)); arrive($('book-open'), from); }
});
$('shelf-continue')?.addEventListener('click', event => {
  const index = Number(event.target.closest?.('[data-continue]')?.dataset.continue);
  if (Number.isInteger(index) && lessons[index]) { if (continueReading(index) !== false) showReader(); }
});
$('shelf-books')?.addEventListener('click', event => {
  if (!event.target.closest?.('#shelf-import')) return;
  showView('import'); currentView = 'import'; trail.to('import'); });
$('import-back')?.addEventListener('click', () => $('nav-shelf')?.click());
if (['shelf', 'world', 'cat'].includes(initialView)) renderMyShelf();
if (initialView === 'notebook') renderNotebook();
if (initialView === 'shop') { shopkeeper.open(); loadPublicBooks(); }
paintPurse(); $('purse')?.addEventListener('click', () => $('nav-shop').click());
if (initialView === 'world') loadPublicBooks();
if (initialHash.startsWith('home-') && initialView === 'world') home.call(initialHash.slice(5));
renderHistory();
if (['public', 'history'].includes(initialView)) margin.week.load();
if (initialView === 'public') {
  const match = /^book-([0-9a-f]{32})$/.exec(initialHash);
  if (match) openPublicBook(match[1]); else loadPublicBooks();
}
// The way on from a story is known before its last sentence.
if (['shelf', 'practice'].includes(initialView)) loadPublicBooks();
if (initialView === 'world') tables.arrive();
trail.start(tableOf(initialHash) ? 'world' : initialHash);
speaks = true; if (storageError || refused) warnOnce();
