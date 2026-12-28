// Runs the browser checks side by side, each with its own server, port and data folder.
//   node test/run-checks.mjs [--jobs=4] [--shard=1/3] [--no-3d] [part of a file name ...]
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const LIMIT_MS = 180_000;
// Started first, so that a long check is not left running alone at the end.
// These are about the 3D scenes, so --no-3d leaves them out.
const NEEDS_3D = ['large-things-browser.mjs', 'clicks-browser.mjs', 'seat-manners-browser.mjs', 'walk-browser.mjs', 'relay-browser.mjs', 'tables-browser.mjs', 'tables-manners-browser.mjs', 'flat-browser.mjs', 'home-browser.mjs', 'home-classroom-browser.mjs', 'home-rooms-browser.mjs', 'map-names-browser.mjs', 'journey-browser.mjs', 'night-browser.mjs', 'immersive-browser.mjs', 'beside-browser.mjs', 'new-places-browser.mjs', 'pavilion-browser.mjs', 'together-alone-browser.mjs', 'together-games-browser.mjs', 'together-desk-browser.mjs', 'together-table-browser.mjs', 'together-first-browser.mjs', 'full-table-browser.mjs', 'reach-browser.mjs'];
const LONGEST = ['walk-browser.mjs', 'night-browser.mjs', 'home-rooms-browser.mjs', 'map-names-browser.mjs', 'browser-e2e.mjs', 'reach-browser.mjs'];

const args = process.argv.slice(2), names = args.filter(arg => !arg.startsWith('--'));
const option = (name, fallback) => args.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const no3d = args.includes('--no-3d');
const jobs = Number(option('jobs', Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)))));
const [shard, shards] = option('shard', '1/1').split('/').map(Number);
if (!(Number.isInteger(jobs) && jobs > 0 && Number.isInteger(shard) && Number.isInteger(shards) && shard > 0 && shard <= shards)) throw new Error('Use --jobs=4 and --shard=1/3.');

// Compiled packages in .deps load only in the Python version that installed them.
const usable = 'import sys; sys.path.insert(0, ".deps"); import googletrans, pypdf, youtube_transcript_api; from PIL import _imaging; sys.exit(sys.version_info < (3, 10))';
const python = [process.env.PYTHON, 'python3', 'python3.14', 'python3.13', 'python3.12', 'python3.11', 'python3.10'].filter(Boolean)
  .find(command => spawnSync(command, ['-c', usable], { cwd:root }).status === 0);
if (!python) throw new Error('No Python 3.10 or later can load the packages in .deps. Install requirements.txt with the Python you use, or set PYTHON to it.');

const rank = file => (LONGEST.indexOf(file) + 1) || LONGEST.length + 1;
const queue = readdirSync(join(root, 'test')).filter(file => /browser.*\.mjs$/.test(file))
  .filter(file => !no3d || !NEEDS_3D.includes(file))
  .filter(file => !names.length || names.some(name => file.includes(name)))
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).filter((_, index) => index % shards === shard - 1);
if (!queue.length) throw new Error('No browser check matches.');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
// Each child leads its own process group, so stopping it also stops the Chrome it opened.
const running = new Set();
function start(command, commandArgs, env, log) {
  const output = openSync(log, 'a');
  const child = spawn(command, commandArgs, { cwd:root, env:{ ...process.env, ...env }, stdio:['ignore', output, output], detached:true });
  closeSync(output); running.add(child);
  child.done = new Promise(resolve => { child.once('exit', code => resolve(code ?? 1)); child.once('error', () => resolve(1)); });
  return child;
}
function stop(child) { running.delete(child); try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ } }
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { for (const child of [...running]) stop(child); process.exit(1); });

async function check(file) {
  const folder = mkdtempSync(join(tmpdir(), 'lingtype-check-')), log = join(folder, 'check.log'), serverLog = join(folder, 'server.log');
  const port = await freePort(), url = `http://127.0.0.1:${port}/`, began = Date.now();
  const server = start(python, ['server.py'], { LINGTYPE_HOST:'127.0.0.1', LINGTYPE_PORT:String(port), LINGTYPE_DATA_DIR:join(folder, 'data') }, serverLog);
  let problem = 'the server did not start', test;
  try {
    let ready = false;
    for (let i = 0; i < 200 && !ready && server.exitCode === null; i++) { try { ready = (await fetch(url)).ok; } catch { await sleep(100); } }
    if (ready) {
      test = start(process.execPath, [join('test', file)], { LINGTYPE_URL:url, ...(no3d ? { LINGTYPE_NO_3D:'1' } : {}), LINGTYPE_SKIP_NETWORK:process.env.LINGTYPE_SKIP_NETWORK ?? '1' }, log);
      let timer; const late = new Promise(resolve => { timer = setTimeout(resolve, LIMIT_MS, 'late'); });
      const code = await Promise.race([test.done, late]); clearTimeout(timer);
      problem = code === 'late' ? `still running after ${LIMIT_MS / 1000}s` : code ? `exit code ${code}` : '';
    }
  } finally { if (test) stop(test); stop(server); await server.done; }
  console.log(`${problem ? 'FAIL' : 'ok  '} ${file} ${((Date.now() - began) / 1000).toFixed(1)}s${problem && ` (${problem})`}`);
  if (problem) { let text = ''; try { text = readFileSync(test ? log : serverLog, 'utf8'); } catch { /* nothing was written */ } console.log(`${text.slice(-3000)}\nLogs: ${folder}\n`);
    // GitHub shows this beside the run, also to whoever cannot open the log.
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${file}::${`${problem}\n${text.slice(-1500)}`.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`); }
  else rmSync(folder, { recursive:true, force:true, maxRetries:3 });
  return !problem;
}

const total = queue.length; let failed = 0;
await Promise.all(Array.from({ length:Math.min(jobs, total) }, async () => { while (queue.length) if (!await check(queue.shift())) failed++; }));
console.log(`${total - failed} of ${total} browser checks passed`);
process.exitCode = failed ? 1 : 0;
