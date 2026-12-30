// The Rex plugin's helper, with real servers and notes but a fake `rex`. Never touches a real pane.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const here = import.meta.dirname;
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hostnote-plugin-')));
const bin = path.join(dir, 'bin'), web = path.join(dir, 'shop/web'), api = path.join(dir, 'shop/api'), other = path.join(dir, 'blog');
for (const d of [bin, web, api, other]) fs.mkdirSync(d, { recursive: true });
const id = (n) => 'block:11111111-2222-3333-4444-55555555555' + n;
const session = 'session:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const children = [];

// Fake Rex: panes.json holds what runs where, calls.log every split, open and write.
fs.writeFileSync(path.join(bin, 'rex'), `#!${process.execPath}
const fs = require('fs'), dir = ${JSON.stringify(dir)};
const args = process.argv.slice(2).filter((a) => a !== '--autostart=false');
const panes = JSON.parse(fs.readFileSync(dir + '/panes.json'));
const log = (v) => fs.appendFileSync(dir + '/calls.log', JSON.stringify(v) + '\\n');
const print = (v) => console.log(JSON.stringify(v));
const as = (p) => ({ pid: p.pid ?? 42, name: p.name, cwd: p.cwd });
if (args[0] !== 'block') { log(args); print({}); }
else if (args[1] === 'inspect') print({ session_id: '${session}', block: { block_id: args[2], window_id: panes[args[2]].tab } });
else if (args[1] === 'ls') print({ blocks: Object.entries(panes).map(([block_id, p]) => ({ block_id, window_id: p.tab })) });
else {
  const p = panes[args[5]], method = args[6], typed = dir + '/typed';
  const text = fs.existsSync(typed) ? fs.readFileSync(typed, 'utf8') : '';
  const rule = '─'.repeat(80);
  if (method === 'process') print({ foreground: as(p) });
  if (method === 'title') print({ title: p.title });
  if (method === 'program_status') print({ records: [{ app: p.name, owner: as(p), state: p.state ?? 'idle' }] });
  if (method === 'modes') print({ modes: [{ name: 'bracketed_paste', set: true }] });
  if (method === 'format') print({ content: rule + '\\n❯ ' + text + '\\n' + rule + '\\n  ? for shortcuts' });
  if (method === 'write') {
    const { data } = JSON.parse(args[7]);
    log(['write', args[5], data]);
    fs.writeFileSync(typed, data.replace(/^\\x1b\\[200~|\\x1b\\[201~$/g, ''));
    print({ bytes_written: Buffer.byteLength(data) });
  }
}
`, { mode: 0o755 });
const withBrowser = (on) => on ? fs.writeFileSync(path.join(bin, 'terminal-browser'), '#!/bin/sh\necho "browser $*"\nexec sleep 60\n', { mode: 0o755 })
  : fs.rmSync(path.join(bin, 'terminal-browser'), { force: true });
const panes = (v) => fs.writeFileSync(path.join(dir, 'panes.json'), JSON.stringify(v));
const calls = () => {
  const file = path.join(dir, 'calls.log');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  fs.rmSync(file, { force: true });
  fs.rmSync(path.join(dir, 'typed'), { force: true });
  return lines;
};
const env = { HOME: dir, PATH: [bin, '/usr/bin', '/bin', '/usr/sbin'].join(':') };
const helper = async (...args) => JSON.parse((await promisify(execFile)(process.execPath, [path.join(here, 'plugin.mjs'), ...args], { env })).stdout);

// A program in its own folder and process group, as in a pane. Resolves with the first thing it prints.
const run = (cwd, args, pane, bin = process.execPath) => new Promise((resolve, reject) => {
  const child = spawn(bin, args, { cwd, env: pane ? { ...env, REX_BLOCK: pane } : env, detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  child.stdout.once('data', (d) => resolve({ child, text: String(d) }));
  child.once('exit', (code) => reject(new Error('exited with ' + code)));
});
const server = (type) => `const s = require('http').createServer((q, r) => {
  r.setHeader('content-type', '${type}'); r.end('<h1>Hi</h1>'); }).listen(0, '127.0.0.1', () => console.log(s.address().port))`;
const serve = async (cwd, type, pane) => Number((await run(cwd, ['-e', server(type)], pane)).text);
// As Next.js does: a command starts the server, which changes its title. ps then shows no environment for it.
const serveHidden = (cwd, pane) => run(cwd, ['-e', `require('child_process').spawn(process.execPath,
  ['-e', ${JSON.stringify("process.title = 'next-server (v16.0.0)';" + server('text/html'))}], { stdio: 'inherit' })`], pane);
const note = (folder, text, reply = '') => fs.appendFileSync(path.join(folder, '.hostnote.md'), `- / · \`h1\` "Hi" — ${text} <!-- id:${text.length}ab -->${reply}\n`);
const agent = (label, cwd, more) => ({ tab: 'window:1', name: label, cwd, title: label + ' title', ...more });
const browser = { tab: 'window:1', name: 'node', cwd: web };

try {
  const shop = path.join(dir, 'shop');
  withBrowser(true);
  panes({ [id(1)]: agent('codex', shop) });
  // This Mac may have hostnotes of its own running: then it offers those.
  const nothing = await helper('annotate', id(1));
  assert.match(nothing.say ?? nothing.title, /^No dev server (is running )?in ~\/shop\./);
  const [site, json, blog] = await Promise.all([serve(web, 'text/html'), serve(api, 'application/json'), serve(other, 'text/html')]);
  assert.deepEqual(await helper('annotate', id(1)), {});
  const [split, ...none] = calls();
  assert.deepEqual(none, []);
  assert.deepEqual(split.slice(0, 6), ['split', '-s', session, '-b', id(1), '--split=right']);
  assert.deepEqual(split.slice(-4), [path.join(here, 'plugin.mjs'), 'pane', id(1), String(site)]);
  console.log('ok   one dev server in the folder opens beside the agent; an API and another project do not count');

  // The review an agent started itself, then the plugin's own beside it.
  const { text: started } = await run(web, [path.join(here, 'hostnote.mjs'), String(site)]);
  const first = /notes at (\S+)/.exec(started)[1];
  assert.deepEqual(await helper('annotate', id(1)), {});
  assert.equal(calls().length, 1);
  const { child: opened, text } = await run(web, split.slice(split.indexOf('--') + 2));
  const second = text.match(/browser open (\S+)/)[1];
  assert.notEqual(second, first);
  assert.equal((await (await fetch(first + '/__hostnote/agent')).json()), null);
  assert.equal((await (await fetch(second + '/__hostnote/agent')).json()).label, 'Codex');
  const origin = (await fetch(first + '/__hostnote/notes')).headers.get('hostnote-box'); // where its note box is
  const start = /"run":"([\w-]+)"/.exec(await (await fetch(origin)).text())[1];
  await fetch(origin + '/notes', { method: 'POST', headers: { origin, 'x-hostnote': start }, body: JSON.stringify({ kind: 'element', page: '/', selector: 'h1', text: 'Hi', note: 'Shared' }) });
  assert.equal((await (await fetch(second + '/__hostnote/notes')).json())[0].note, 'Shared');
  console.log('ok   a hostnote tied elsewhere is left alone: a new one, tied to this agent, shares its notes');

  const docs = await serve(web, 'text/html');
  const { items } = await helper('annotate', id(1));
  assert.deepEqual(items.slice(0, 2).map((i) => i.id).sort(), ['port:' + docs, 'port:' + site].sort());
  const mine = items.filter((i) => i.id.startsWith('review:') && [first, second].includes('http://localhost:' + i.id.slice(7)));
  assert.deepEqual(mine.map((i) => i.detail), ['1 open', '1 open']);
  assert.deepEqual(mine.map((i) => i.subtitle).sort(), ['~/shop/web · No agent', '~/shop/web · Sends to the Codex that started it']);
  assert.ok(!items.some((i) => i.id === 'port:' + blog || i.id === 'port:' + json));
  calls();
  await helper('annotate', id(1), mine[0].id);
  assert.deepEqual(calls()[0].slice(-3), ['terminal-browser', 'open', 'http://localhost:' + mine[0].id.slice(7)]);
  process.kill(-opened.pid, 'SIGHUP');
  await new Promise((resolve) => opened.once('close', resolve));
  await assert.rejects(fetch(second));
  console.log('ok   several servers make a list, with running hostnotes and their open notes; closing the pane stops its hostnote');

  // The project now has two servers of nobody's. The agent's own is in another folder.
  const opens = (port, pane) => assert.deepEqual(calls().map((c) => c.slice(-3)), [['pane', pane, String(port)]]);
  const own = await serve(other, 'text/html', id(1));
  const looked = path.join(dir, 'agent-browser');
  fs.symlinkSync(process.execPath, looked);
  await run(other, ['-e', server('text/html')], id(1), looked);
  assert.deepEqual(await helper('annotate', id(1)), {});
  opens(own, id(1));
  note(other, 'From the blog');
  assert.deepEqual((await helper('send', id(1))).items.map((i) => i.id).sort(), ['notes:' + other, 'notes:' + web]);
  fs.rmSync(path.join(other, '.hostnote.md'));
  console.log("ok   the one server this session started opens without a list, wherever it is, and its notes can be sent; Terminal Browser's helper does not count");

  panes({ [id(1)]: agent('codex', shop), [id(4)]: agent('claude', shop, { tab: 'window:4' }), [id(5)]: agent('claude', web, { tab: 'window:5' }) });
  const { child: next, text: hiddenPort } = await serveHidden(web, id(4));
  const pids = (await promisify(execFile)('pgrep', ['-g', String(next.pid)])).stdout.trim().split('\n').filter((p) => p !== String(next.pid));
  assert.equal(pids.length, 1);
  // Only whether the name shows: never print what ps -E returns.
  assert.ok(!(await promisify(execFile)('ps', ['-Eww', '-o', 'command=', '-p', pids[0]])).stdout.includes('REX_BLOCK='));
  assert.deepEqual(await helper('annotate', id(4)), {});
  opens(Number(hiddenPort), id(4));
  console.log('ok   a server that hides its environment is found by the command that started it');

  await sleep(1100);   // ps counts whole seconds
  const newer = await serve(api, 'text/html', id(1));
  const { text: noted } = await run(other, [path.join(here, 'hostnote.mjs'), String(own)]);
  const list = (await helper('annotate', id(1))).items;
  assert.deepEqual(list.slice(0, 2).map((i) => [i.id, i.detail]), [['port:' + newer, 'This session'], ['port:' + own, 'This session']]);
  assert.deepEqual(list.slice(2, 5).map((i) => i.id).sort(), [site, docs, Number(hiddenPort)].map((p) => 'port:' + p).sort());
  assert.ok(list.slice(2).every((i) => i.detail !== 'This session'));
  assert.equal('http://localhost:' + list[5].id.slice(7), /notes at (\S+)/.exec(noted)[1]);
  assert.deepEqual(calls(), []);
  console.log("ok   several of this session's make a list: they come first, newest first, and so do their hostnotes");

  await promisify(execFile)('git', ['init', '-q', shop]);
  const byFolder = (await helper('annotate', id(5))).items.filter((i) => i.id.startsWith('port:'));
  assert.deepEqual(byFolder.map((i) => i.id), [...[site, docs, Number(hiddenPort)].sort((a, b) => a - b), newer].map((p) => 'port:' + p));
  assert.ok(byFolder.every((i) => !i.detail));
  assert.deepEqual(calls(), []);
  console.log("ok   a session with no server gets the project's, its own folder first");

  withBrowser(false);
  await helper('annotate', id(1), 'port:' + site);
  assert.ok(calls()[0].includes('--split=below'));
  await helper('annotate', id(1), mine[0].id);
  assert.deepEqual(calls(), [['open', 'http://localhost:' + mine[0].id.slice(7)]]);
  console.log('ok   without Terminal Browser the page opens in the usual browser');

  // The notes are in shop/web. The agent works in shop, on an account hostnote knows nothing about.
  const claude = agent('claude', shop);
  panes({ [id(1)]: claude, [id(2)]: browser, [id(3)]: agent('codex', shop, { tab: 'window:2' }) });
  assert.deepEqual(await helper('send', id(2)), { say: 'Sent to Claude Code.' });
  const [paste, enter, ...more] = calls();
  assert.deepEqual([paste[1], enter, more], [id(1), ['write', id(1), '\r'], []]);
  assert.ok(paste[2].includes(path.join(web, '.hostnote.md')));
  console.log('ok   from the browser pane, the notes go to the one agent in the same tab, whatever its account');

  panes({ [id(1)]: claude, [id(2)]: browser, [id(3)]: agent('codex', shop) });
  const which = await helper('send', id(2));
  assert.deepEqual(which.items.map((i) => [i.id, i.title]), [[id(1), 'Claude Code'], [id(3), 'Codex']]);
  assert.deepEqual(calls(), []);
  assert.deepEqual(await helper('send', id(2), id(1)), { say: 'Sent to Claude Code.' });
  assert.ok(calls().every((c) => c[1] === id(1)));
  panes({ [id(2)]: browser, [id(3)]: agent('codex', shop) });
  assert.match((await helper('send', id(2), id(1))).say, /just closed/);
  assert.deepEqual(calls(), []);
  console.log('ok   two agents in the tab: asks, sends to the one picked, and to no other when it is gone');

  panes({ [id(1)]: { ...claude, state: 'working' } });
  assert.match((await helper('send', id(1))).say, /busy/);
  panes({ [id(2)]: browser });
  assert.match((await helper('send', id(2))).say, /no agent/);
  panes({ [id(1)]: claude });
  note(api, 'More salt');
  assert.deepEqual((await helper('send', id(1))).items.map((i) => i.id).sort(), ['notes:' + api, 'notes:' + web]);
  for (const d of [web, api]) fs.writeFileSync(path.join(d, '.hostnote.md'), '');
  note(web, 'Closed', ' → done: yes');
  assert.match((await helper('send', id(1))).say, /^No open notes in ~\/shop\.$/);
  assert.deepEqual(calls(), []);
  console.log('ok   says why nothing was sent: busy, no agent, no open notes');
} finally {
  for (const c of children) try { process.kill(-c.pid, 'SIGKILL'); } catch {}
  fs.rmSync(dir, { recursive: true, force: true });
}
