// Run against a running server (python server.py); set LINGTYPE_URL to change the address.
// A book of one's own is renamed and removed from its page; samples cannot be.
// Typing is counted as daily practice on the history page.
import assert from 'node:assert/strict';
import { Browser } from './helpers/browser.mjs';

const base = process.env.LINGTYPE_URL || 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const browser = await Browser.launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width:1280, height:900 });
  const wait = async (check, label) => {
    for (let i = 0; i < 100; i++) { if (await page.eval(check)) return; await sleep(100); }
    throw new Error(`Timed out: ${label} ${JSON.stringify(page.consoleErrors)}`);
  };
  const type = async text => {
    for (const char of text) {
      await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:char, text:char });
      await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:char });
      await sleep(25);
    }
  };
  await page.goto(`${base}?manage=${Date.now()}`, { settleMs:300 });
  await page.eval('localStorage.clear(); indexedDB.deleteDatabase("lingtype")');
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:500 });
  await page.eval(() => { window.confirm = () => true; });

  // A sample's page offers neither.
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'At the coffee shop').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'sample page');
  assert.equal(await page.eval(() => document.getElementById('book-manage').hidden), true);

  // Typing part of it, then leaving, counts today's practice.
  await page.eval(() => document.getElementById('preview-start').click());
  await wait(() => document.getElementById('typing'), 'reader');
  await page.eval(() => document.getElementById('typing-stage').click());
  await type('Could I have a cup');
  await page.eval(() => document.getElementById('nav-history').click());
  await wait(() => document.getElementById('view-history')?.hidden === false, 'history');
  const activity = await page.eval(() => JSON.parse(localStorage.getItem('lingtype-activity') || '{}'));
  const [today] = Object.values(activity);
  assert.equal(Object.keys(activity).length, 1);
  assert.ok(today.ms > 0 && today.chars === 18 && today.runs === 1, JSON.stringify(today));
  assert.match(await page.eval(() => document.getElementById('activity-tiles').textContent), /連續練習1\s*天/);
  assert.equal(await page.eval(() => document.querySelectorAll('#activity-charts .chart').length), 2);
  // Finishing the same run later adds only what was typed since.
  await page.eval(() => document.getElementById('nav-shelf').click());
  await page.eval(() => document.querySelector('[data-continue]').click());
  await wait(() => document.getElementById('typing')?.value === 'Could I have a cup', 'resumed');
  await page.eval(() => document.getElementById('typing-stage').click());
  await type(' of coffee, please? I would like it with milk. Thank you for your help.');
  await wait(() => document.getElementById('result')?.hidden === false, 'result');
  const after = Object.values(await page.eval(() => JSON.parse(localStorage.getItem('lingtype-activity'))))[0];
  assert.equal(after.chars, 'Could I have a cup of coffee, please? I would like it with milk. Thank you for your help.'.length);
  assert.equal(after.runs, 2);

  // A book of one's own: rename it, then remove it.
  await page.eval(() => {
    document.getElementById('nav-shelf').click();
    document.getElementById('nav-shelf').click(); document.getElementById('shelf-import').click();
    document.getElementById('import-title').value = 'Draft title';
    document.getElementById('import-text').value = 'A lighthouse stood on the cliff.\n\nIts keeper wrote every night.';
    document.getElementById('import-form').requestSubmit();
  });
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false && document.getElementById('choose-heading').textContent === 'Draft title', 'own book page');
  assert.equal(await page.eval(() => document.getElementById('book-manage').hidden), false);
  await page.eval(() => document.getElementById('book-rename').click());
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), true);
  await page.eval(() => { document.getElementById('rename-input').value = '   '; document.getElementById('rename-form').requestSubmit(); });
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), true, 'an empty title is refused');
  assert.match(await page.eval(() => document.getElementById('rename-error').textContent), /書名/);
  await page.eval(() => { document.getElementById('rename-input').value = '  The   Lighthouse  '; document.getElementById('rename-form').requestSubmit(); });
  assert.equal(await page.eval(() => document.getElementById('rename-dialog').open), false);
  assert.equal(await page.eval(() => document.getElementById('choose-heading').textContent), 'The Lighthouse');
  await page.goto(`${base}?manage=${Date.now()}#shelf`, { settleMs:500 });
  await page.eval(() => { window.confirm = () => true; });
  assert.ok(await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].some(node => node.textContent === 'The Lighthouse')), 'the new title is kept');
  await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].find(node => node.textContent === 'The Lighthouse').click());
  await wait(() => document.getElementById('lesson-chooser')?.hidden === false, 'renamed book page');
  await page.eval(() => document.getElementById('book-delete').click());
  await wait(() => document.getElementById('view-shelf')?.hidden === false, 'back on the shelf');
  assert.ok(!(await page.eval(() => [...document.querySelectorAll('#shelf-books .book')].some(node => node.textContent === 'The Lighthouse'))), 'the book is gone');
  assert.ok(!(await page.eval(() => localStorage.getItem('lingtype-custom-lessons') || '')).includes('Lighthouse'));
  assert.deepEqual(page.consoleErrors, []);
  console.log('renaming and removing own books, and daily practice, passed');
} finally { await browser.close(); }
