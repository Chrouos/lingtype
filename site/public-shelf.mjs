// The community bookshelf: shared books with covers, likes, readers, completion rates, rankings and comments.
// `app` is what changes while the page is open: which view is shown, and whether something is being typed or restored.
import { createCommentTracker } from './comment-pending.mjs';
import { cleanShelf, coverColors, coverPicture, levelOf, typingMinutes } from './community.mjs';
import { drainPublicAttempts, drainPublicReads, drainPublicStarts, pendingPublicAttempts, pendingPublicReads, pendingPublicStarts, queuePublicRead, withPublicAttemptTimeout } from './community-progress.mjs';
import { createCoverUploadQueue } from './cover-upload.mjs';
import { escapeHtml, lessons } from './data.mjs';
import { dateLocale } from './i18n.mjs';
import { readWorkbook } from './workbook.mjs';

export function createPublicShelf({ $, t, storage, visitor, language, BOOK_ID, app, ask, sure, localError, announce, showView, readerName, saveReaderName, readOwnerKeys, forgetOwnerKey, deletePublicBook, reportStorageError, renderMyShelf, reward, practicePublicBook }) {
  const commentTracker = createCommentTracker(storage);
  let shelf = cleanShelf(), shelfCategory = '', shelfPage = 1, shelfTotal = 0, shelfCategories = [], openBookId = null, shelfSearchTimer;
  let detailVersion = 0, communityRun = 0, likePending = false;
  const detailIsCurrent = (id, version) => app.currentView === 'public' && openBookId === id && detailVersion === version;
  const coverVersions = {};
  // Imports file their lessons under short codes; shelves show them by name.
  function categoryName(category) { const key = `public.cat.${category}`, name = t(key); return name === key ? category : name; }
  function postCommunity(id, action, body, signal) {
    return Promise.resolve().then(() => fetch(`/api/workbooks/${id}/community/${action}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), ...(signal ? {signal} : {})}));
  }
  function publicQueueFlusher(pending, drain, action, onSuccess = () => {}) {
    let sending = false, retryTimer;
    return async function flush() {
      if (sending || app.restoringBackup) return;
      clearTimeout(retryTimer); sending = true;
      let failed = false;
      try {
        const result = await drain(storage, async (bookId, payload) => {
          const version = detailVersion;
          const response = await withPublicAttemptTimeout(signal => postCommunity(bookId, action, payload, signal));
          if (response.ok && !app.restoringBackup) onSuccess(bookId, version);
          return response;
        }, () => app.restoringBackup);
        failed = result.retry;
        if (result.discarded || result.capacity) {
          const notice = $('workspace-notice');
          if (notice) { notice.textContent = t(result.discarded ? 'notice.publicAttemptRejected' : 'notice.publicAttemptCapacity'); notice.hidden = false; }
        }
      } finally {
        sending = false;
        if (pending(storage).length && !app.restoringBackup) {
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

  function showShelf(on) {
    if ($('public-detail')) $('public-detail').hidden = on;
    if ($('public-shelf')) $('public-shelf').hidden = !on; else if ($('public-books')) $('public-books').hidden = !on;
    if (on) { openBookId = null; detailBook = null; detailVersion++; communityRun++; likePending = false; }
  }
  const levelName = book => levelOf(book) ? t(`level.${levelOf(book)}`) : '';
  function coverHtml(book, size = '') {
    const [ink, paper] = coverColors(book.id), version = coverVersions[book.id] ? `?v=${coverVersions[book.id]}` : '';
    return `<div class="cover${size}" style="--ink:${ink};--paper:${paper};--fit:${Math.min(1, 11 / Math.max(...book.title.split(/[\s-]+/).map(word => word.length))).toFixed(2)}"><span class="cover-tag">${escapeHtml(categoryName(book.category) || t('book.languageShort'))}</span>${levelOf(book) ? `<span class="cover-level">${escapeHtml(t(`level.${levelOf(book)}`))}</span>` : ''}${book.title.length > 45 ? '' : coverPicture(book.id, book.title)}<span class="cover-title" lang="en">${escapeHtml(book.title)}</span>${book.hasCover ? `<img src="/api/workbooks/${book.id}/cover${version}" alt="" loading="lazy">` : ''}</div>`;
  }
  const rateText = book => book.completionRate === null ? t('public.rateNone') : t('public.rate', { n:book.completionRate });
  function renderShelf() {
    const list = $('public-books'), message = $('public-message'); if (!list || !message) return;
    const books = shelf.books;
    const ownerKeys = readOwnerKeys();
    message.textContent = books.length ? '' : ($('public-search')?.value.trim() || shelfCategory ? t('public.noMatch') : t('public.empty'));
    list.innerHTML = books.map(book => `<li class="shelf-book"><button class="cover-button" type="button" data-book-id="${book.id}" tabindex="-1" aria-hidden="true">${coverHtml(book)}</button><h3><button class="book" type="button" data-book-id="${book.id}">${escapeHtml(book.title)}</button></h3><p class="book-meta">${escapeHtml([levelName(book), categoryName(book.category), book.authors.slice(0, 3).join(', ') + (book.authors.length > 3 ? ', …' : ''), book.words ? t('public.minutes', { n:typingMinutes(book.words) }) : ''].filter(Boolean).join(' · '))}</p><p class="book-stats"><span aria-label="${escapeHtml(t('public.likesAria', { n:book.likes }))}">♥ ${book.likes}</span><span>${escapeHtml(t('public.reads', { n:book.reads }))}</span><span>${escapeHtml(rateText(book))}</span>${book.readingNow ? `<span class="now-reading">${escapeHtml(t('public.readingNow', { n:book.readingNow }))}</span>` : ''}</p>${ownerKeys[book.id] ? `<button class="btn-quiet" type="button" data-remove-book="${book.id}">${escapeHtml(t('public.remove'))}</button>` : ''}</li>`).join('');
    const pages = Math.max(1, Math.ceil(shelfTotal / 24));
    if ($('public-pagination')) $('public-pagination').hidden = pages <= 1;
    if ($('public-page')) $('public-page').textContent = t('public.page', { page:shelfPage, pages });
    if ($('public-prev')) $('public-prev').disabled = shelfPage <= 1;
    if ($('public-next')) $('public-next').disabled = shelfPage >= pages;
    if (app.currentView === 'world') renderMyShelf();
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
    return rows.map((row, index) => `<li><strong>${String(index + 1).padStart(2, '0')}</strong><div><b>${escapeHtml(row.author)}</b>${withTitle ? `<button class="link" type="button" data-book-id="${row.bookId}">${escapeHtml(row.title)}</button>` : `<span>${escapeHtml(t('public.accuracy', { n:Math.round(row.accuracy) }))}</span>`}</div><span class="wpm">${Math.round(row.wpm)} WPM</span></li>`).join('');
  }
  const when = date => { const value = new Date(date); return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString(dateLocale[language.value]); };
  const quoted = comment => comment.quote ? `<blockquote class="quoted" lang="en">${escapeHtml(comment.quote)}</blockquote>` : '';
  const said = comment => comment.text ? `<p class="quote">${escapeHtml(comment.text)}</p>` : '';
  function renderRail() {
    const { week, activity } = shelf;
    if ($('public-week-text')) $('public-week-text').textContent = week.readers || week.finished || week.comments ? t('week.text', week) : t('week.empty');
    if ($('public-activity')) $('public-activity').innerHTML = activity.length ? activity.map(event => `<li><p>${event.kind === 'finished' ? '' : ''}<b>${escapeHtml(event.kind === 'finished' ? t('feed.finished', { author:event.author }) : t('feed.shared'))}</b> <button class="link" type="button" data-book-id="${event.bookId}">${escapeHtml(event.title)}</button></p><small>${escapeHtml(when(event.createdAt))}</small></li>`).join('') : `<li class="rail-empty">${escapeHtml(t('feed.empty'))}</li>`;
    if ($('public-ranking')) $('public-ranking').innerHTML = shelf.ranking.length ? rankingHtml(shelf.ranking, true) : `<li class="rail-empty">${escapeHtml(t('public.rankingEmpty'))}</li>`;
    if ($('public-comments')) $('public-comments').innerHTML = shelf.comments.length ? shelf.comments.map(comment => `<li><p><b>${escapeHtml(comment.author)}</b> · <button class="link" type="button" data-book-id="${comment.bookId}">${escapeHtml(comment.title)}</button></p>${quoted(comment)}${said(comment)}<small>${escapeHtml(when(comment.createdAt))}</small></li>`).join('') : `<li class="rail-empty">${escapeHtml(t('public.recentEmpty'))}</li>`;
  }
  async function loadPublicBooks() {
    const list = $('public-books'), message = $('public-message'); if (!list || !message) return;
    clearTimeout(shelfSearchTimer);
    const run = ++app.publicRun;
    message.textContent = t('public.loading'); list.innerHTML = '';
    try {
      const params = new URLSearchParams({ query:$('public-search')?.value || '', category:shelfCategory, sort:$('public-sort')?.value || 'likes', page:String(shelfPage), visitor });
      const {response, data} = await withPublicAttemptTimeout(async signal => {
        const response = await fetch(`/api/workbooks?${params}`, {signal});
        return {response, data:await response.json()};
      });
      if (run !== app.publicRun) return;
      if (!response.ok || !Array.isArray(data.books)) throw new Error(data.error || '');
      shelfTotal = Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : data.books.length;
      const last = Math.max(1, Math.ceil(shelfTotal / 24));
      if (shelfPage > last) { shelfPage = last; return loadPublicBooks(); }
      shelfCategories = Array.isArray(data.categories) ? data.categories.filter(value => typeof value === 'string' && value.length <= 40) : [];
      // A selected category can disappear while another reader removes its last
      // book. Re-query the unfiltered shelf instead of presenting its old empty
      // results as though they belonged to the reset filter.
      if (shelfCategory && !shelfCategories.includes(shelfCategory)) {
        shelfCategory = ''; shelfPage = 1; return loadPublicBooks();
      }
      shelf = cleanShelf(data);
      renderFilters(); renderShelf(); renderRail();
    } catch (error) { if (run === app.publicRun) message.textContent = error.message === 'Community request timed out' ? t('public.loadFail') : localError(error.message, 'public.loadFail'); }
  }
  function statsText(book) {
    return [`♥ ${book.likes}`, t('public.reads', { n:book.reads }), ...(book.practiceCount ? [t('public.practices', { n:book.practiceCount })] : []), ...(book.readingNow ? [t('public.readingNow', { n:book.readingNow })] : [])].join(' · ');
  }
  async function openPublicBook(id) {
    const detail = $('public-detail'), message = $('public-message');
    if (!detail || !message || !BOOK_ID.test(id)) return;
    const opener = document.activeElement?.matches?.('[data-book-id]') ? document.activeElement : null;
    clearTimeout(shelfSearchTimer);
    if (app.started !== null && !app.paused && !app.finished) $('pause')?.click();
    const run = ++app.publicRun;
    showView('public'); app.currentView = 'public'; showShelf(true); message.textContent = t('public.loading');
    try {
      const {response, data} = await withPublicAttemptTimeout(async signal => {
        const response = await fetch(`/api/workbooks/${id}`, {signal});
        return {response, data:await response.json()};
      });
      if (run !== app.publicRun) return;
      if (!response.ok) throw new Error(data.error || t('public.notFound'));
      const item = readWorkbook(JSON.stringify(data));
      const book = shelf.books.find(entry => entry.id === id) || cleanShelf({ books:[{ id, title:item.title, category:typeof data.lesson?.category === 'string' ? data.lesson.category : '', authors:item.authors || [] }] }).books[0];
      const owner = readOwnerKeys()[id];
      const excerpt = item.text.length > 3000 ? `${item.text.slice(0, 3000)}…` : item.text;
      detail.innerHTML = `<button id="public-back" class="btn-quiet back" type="button">${escapeHtml(t('public.back'))}</button><div class="detail-top"><div id="public-cover-box" class="detail-cover">${coverHtml(book, ' large')}</div><div class="detail-info"><p class="eyebrow">${escapeHtml([t('book.language'), categoryName(book.category), item.edited ? t('lessonEdit.edited') : ''].filter(Boolean).join(' · '))}</p><h2>${escapeHtml(item.title)}</h2>${(item.source || item.authors?.length || item.license || item.sourceUrl) ? `<p class="book-meta">${escapeHtml([item.source, item.authors?.join(', '), item.license].filter(Boolean).join(' · '))}${item.sourceUrl ? `${item.source || item.authors?.length || item.license ? ' · ' : ''}<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source.link'))}</a>` : ''}</p>` : ''}<p id="public-stats" class="detail-stats">${escapeHtml(statsText(book))}</p><p id="public-text" class="public-detail-text">${escapeHtml(excerpt)}</p>${excerpt.length > 420 ? `<button id="public-more" class="btn-quiet" type="button" aria-expanded="false" aria-controls="public-text">${escapeHtml(t('public.more'))}</button>` : ''}<div class="public-detail-actions"><button id="add-public-book" class="btn primary" type="button">${escapeHtml(t(lessons.some(entry => entry.publicId === id) ? 'public.open' : 'public.add'))}</button><button id="public-like" class="btn like" type="button" aria-pressed="false" disabled>♡ ${book.likes}</button><button id="public-link" class="btn" type="button">${escapeHtml(t('share.friend'))}</button>${owner ? `<button class="btn" id="public-cover-button" type="button">${escapeHtml(t('public.cover'))}</button><input id="public-cover-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>` : ''}<span id="public-detail-message" class="message" role="status"></span></div></div></div><div class="detail-columns"><section id="public-ranking-box" hidden><h3>${escapeHtml(t('public.bookRanking'))}</h3><ol id="public-book-ranking" class="rank-list"></ol></section><section><h3>${escapeHtml(t('public.comments'))}</h3><form id="public-comment-form" class="comment-form"><textarea id="public-comment" maxlength="1000" rows="2" required aria-label="${escapeHtml(t('public.comment'))}" placeholder="${escapeHtml(t('public.comment'))}"></textarea><div class="form-foot"><input id="public-name" maxlength="40" autocomplete="nickname" aria-label="${escapeHtml(t('public.name'))}" placeholder="${escapeHtml(t('public.namePlaceholder'))}"><button class="btn" type="submit">${escapeHtml(t('public.post'))}</button></div></form><div id="public-pending-comments"></div><ul id="public-comment-list" class="comment-list"></ul></section></div>`;
      showShelf(false); openBookId = id; detailBook = book; communityInfo = null; message.textContent = '';
      if (opener && (document.activeElement === opener || document.activeElement === document.body)) $('public-back')?.focus();
      if ($('public-name')) $('public-name').value = readerName();
      $('add-public-book').addEventListener('click', () => practicePublicBook(id, item));
      $('public-back').addEventListener('click', () => {
        const back = $('public-back');
        showShelf(true); globalThis.history?.replaceState(null, '', '#public');
        loadPublicBooks().then(() => {
          if (document.activeElement === back || document.activeElement === document.body) {
            (document.querySelector?.(`#public-books .book[data-book-id="${id}"]`) || $('public-search'))?.focus();
          }
        });
      });
      $('public-like')?.addEventListener('click', () => communityInfo ? toggleLike(id) : loadCommunity(id));
      $('public-more')?.addEventListener('click', () => { const all = $('public-text').classList.toggle('whole'); $('public-more').setAttribute('aria-expanded', String(all)); $('public-more').textContent = t(all ? 'public.less' : 'public.more'); });
      $('public-link')?.addEventListener('click', () => shareLink(id, item.title, $('public-detail-message')));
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
    } catch (error) { if (run === app.publicRun) message.textContent = error.message === 'Community request timed out' ? t('public.loadFail') : localError(error.message, 'public.notFound'); }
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
        const response = await fetch(`/api/workbooks/${id}/community?visitor=${visitor}`, {signal});
        return {response, data:await response.json()};
      });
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
  // Reported on this visit: out of sight here at once, and with the operator to judge.
  const reportedComments = new Set();
  async function reportComment(id, commentId) {
    reportedComments.add(commentId); paintCommunity(id);
    try { const response = await postCommunity(id, 'report', { visitor, commentId }); if (!response.ok) throw new Error(); $('public-detail-message').textContent = t('person.reported'); }
    catch { reportedComments.delete(commentId); paintCommunity(id); $('public-detail-message').textContent = t('person.reportFail'); }
  }
  function paintCommunity(id) {
    const info = communityInfo; if (!info) return;
    const book = cleanShelf({ books:[{ id, title:'', ...info, comments:Array.isArray(info.comments) ? info.comments.length : 0 }] }).books[0];
    const revealCover = book.hasCover && detailBook && !detailBook.hasCover;
    const known = shelf.books.find(entry => entry.id === id); if (known) Object.assign(known, { ...book, title:known.title, category:known.category, summary:known.summary, words:known.words, authors:known.authors, hasCover:known.hasCover || book.hasCover });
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
    // Until somebody has finished it there is no ranking to show.
    if ($('public-ranking-box')) $('public-ranking-box').hidden = !ranking.length;
    if ($('public-book-ranking')) $('public-book-ranking').innerHTML = rankingHtml(ranking, false);
    const owner = readOwnerKeys()[id];
    const comments = (Array.isArray(info.comments) ? info.comments : []).filter(comment => comment && !reportedComments.has(comment.id) && BOOK_ID.test(comment.id) && typeof comment.author === 'string' && typeof comment.text === 'string');
    if ($('public-comment-list')) $('public-comment-list').innerHTML = comments.length ? comments.map(comment => `<li><p><b>${escapeHtml(comment.author)}</b> <small>${escapeHtml(when(comment.createdAt))}</small>${owner ? ` <button class="btn-quiet" type="button" data-remove-comment="${comment.id}">${escapeHtml(t('public.deleteComment'))}</button>` : ` <button class="btn-quiet" type="button" data-report-comment="${comment.id}">${escapeHtml(t('person.report'))}</button>`}</p>${quoted(comment)}${said(comment)}</li>`).join('') : `<li class="rail-empty">${escapeHtml(t('public.commentsEmpty'))}</li>`;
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
    if (app.restoringBackup) { if ($('public-detail-message')) $('public-detail-message').textContent = t('backup.restoring'); return; }
    const raw = field?.value || '', text = raw.trim(), name = $('public-name')?.value.trim() || '';
    const button = form?.querySelector('[type=submit]');
    if (!text || button?.disabled) return;
    if (button) button.disabled = true;
    try {
      const sent = sendComment(id, { author:name, text });
      renderPendingComments(id);
      if (!commentTracker.isPersistent() && $('public-detail-message')) $('public-detail-message').textContent = t('public.commentStorageFail');
      const outcome = await sent;
      if (app.currentView === 'public' && openBookId === id) renderPendingComments(id);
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
    app.postingCommentCount++;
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
    } finally { app.postingCommentCount--; }
  }
  const commentError = error => [error.definitive ? localError(error.message, 'public.postFail') : t('public.commentUnknown'), !commentTracker.isPersistent() ? t('public.commentStorageFail') : ''].filter(Boolean).join(' ');
  // The sentence being typed can be shared from the text; a quote not yet confirmed can be sent again from the book's page.
  let quoting = null, quoteSending = false;
  function openQuote(id, draft) {
    const dialog = $('quote-dialog'); if (!dialog?.showModal) return;
    quoting = { id, quote:draft.quote };
    $('quote-text').textContent = draft.quote; $('quote-thought').value = draft.text || ''; $('quote-name').value = draft.author ?? readerName(); $('quote-error').textContent = '';
    dialog.showModal();
  }
  // It stays open until the answer comes, so a late answer cannot touch another quote.
  $('quote-cancel')?.addEventListener('click', () => { if (!quoteSending) $('quote-dialog').close(); });
  $('quote-dialog')?.addEventListener('cancel', event => { if (quoteSending) event.preventDefault(); });
  $('quote-dialog')?.addEventListener('close', () => { if (app.currentView === 'practice' && !app.finished && !app.paused) $('typing')?.focus({ preventScroll:true }); });
  $('quote-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const buttons = [...event.target.querySelectorAll('button')], { id, quote } = quoting;
    if (quoteSending) return;
    if (app.restoringBackup) { $('quote-error').textContent = t('backup.restoring'); return; }
    quoteSending = true; for (const button of buttons) button.disabled = true;
    $('quote-error').textContent = t('quote.sending');
    try {
      const outcome = await sendComment(id, { author:$('quote-name').value.trim(), text:$('quote-thought').value.trim(), quote });
      $('quote-dialog').close();
      announce(t(outcome === 'removed' ? 'public.commentRemoved' : 'quote.sent'));
      if (openBookId === id) { renderPendingComments(id); loadCommunity(id); }
    } catch (error) { $('quote-error').textContent = commentError(error); }
    finally { quoteSending = false; for (const button of buttons) button.disabled = false; }
  });
  const deletingComments = new Set();
  async function removeComment(id, comment) {
    const version = detailVersion;
    if (!BOOK_ID.test(comment) || deletingComments.has(comment) || !await ask(t('public.deleteConfirm'), t('ask.delete')) || deletingComments.has(comment)) return;
    deletingComments.add(comment);
    try {
      const {response, data} = await withPublicAttemptTimeout(async signal => {
        const response = await fetch(`/api/workbooks/${id}/community/comments/${comment}`, { method:'DELETE', headers:{'X-Owner-Key':readOwnerKeys()[id] || ''}, signal });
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
  function openShelfBook(event) {
    const target = event.target.closest?.('[data-book-id]') || event.target;
    const id = target.dataset?.bookId;
    if (!id || !BOOK_ID.test(id)) return;
    globalThis.history?.replaceState(null, '', `#book-${id}`); openPublicBook(id);
  }
  $('public-books')?.addEventListener('click', async event => {
    const removeId = event.target.dataset?.removeBook;
    if (removeId && /^[0-9a-f]{32}$/.test(removeId)) {
      if (!await ask(t('public.removeConfirm'), t('ask.remove'))) return;
      const key = readOwnerKeys()[removeId] || '';
      try {
        const { response, data } = await deletePublicBook(removeId, key);
        if (!response.ok) throw new Error(data.error || '');
        forgetOwnerKey(removeId, key);
        loadPublicBooks();
      } catch (error) { $('public-message').textContent = error.uncertain ? t('public.removeUnknown') : localError(error.message, 'public.removeFail'); }
      return;
    }
    openShelfBook(event);
  });
  // A cover that cannot be shown leaves the drawn one underneath.
  document.addEventListener?.('error', event => { if (event.target?.tagName === 'IMG' && event.target.closest('.cover')) event.target.remove(); }, true);
  $('public-ranking')?.addEventListener('click', openShelfBook);
  $('public-comments')?.addEventListener('click', openShelfBook);
  $('public-activity')?.addEventListener('click', openShelfBook);
  $('public-search')?.addEventListener('input', () => { clearTimeout(shelfSearchTimer); ++app.publicRun; shelfPage = 1; shelfSearchTimer = setTimeout(loadPublicBooks, 200); });
  $('public-sort')?.addEventListener('change', () => { clearTimeout(shelfSearchTimer); shelfPage = 1; loadPublicBooks(); });
  $('public-prev')?.addEventListener('click', () => { if (shelfPage > 1) { shelfPage--; loadPublicBooks(); } });
  $('public-next')?.addEventListener('click', () => { if (shelfPage * 24 < shelfTotal) { shelfPage++; loadPublicBooks(); } });
  $('public-filters')?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-category]'); if (!button) return;
    clearTimeout(shelfSearchTimer); shelfCategory = button.dataset.category; shelfPage = 1; renderFilters(); loadPublicBooks();
  });
  return { openPublicBook, showShelf, loadPublicBooks, coverHtml, flushPublicAttempts, uploadCover, categoryName, levelName, postCommunity, shareLink, openQuote, get shelf() { return shelf; }, get openBookId() { return openBookId; } };
}
