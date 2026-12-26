// A real notes file and a fake agent. Never talk to a live session.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { store } from './hostnote.mjs';
import { startHandoff } from './handoff.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hostnote-confirm-'));
const notes = store(path.join(dir, '.hostnote.md'));
const sent = [];
let reply = async () => ({ ok: true, message: 'Queued in Codex.' });
const agent = { label: 'Codex', send(...args) { sent.push(args); return reply(); } };
const hosts = ['127.0.0.1', '::1'];
const handoff = await startHandoff({ agent, notes, hosts, tsName: 'box.example.ts.net' });
try {
  assert.equal(await startHandoff({ agent: null, notes, hosts }), null);
  assert.equal(await startHandoff({ agent, notes, hosts: [...hosts, ...hosts] }), null);
  const { url, label } = handoff.info('127.0.0.1:4000');
  const { origin, host, port, pathname } = new URL(url);
  assert.equal(label, agent.label);
  for (const bad of [undefined, 'unknown', 'localhost.localhost:4000', '127.0.0.2:4000', 'evil.example:4000', 'localhost:4000@elsewhere']) {
    assert.equal(handoff.info(bad), null);
  }
  for (const name of ['localhost', 'box.example.ts.net', '[::1]']) {
    assert.equal(handoff.info(name + ':4000').url, `http://${name}:${port}${pathname}`);
  }
  assert.equal((await fetch(handoff.info('[::1]:4000').url)).status, 200);
  const get = () => fetch(url).then(r => r.text());
  const form = html => 'confirm=' + html.match(/name="confirm" value="([^"]+)"/)[1];
  const post = (body, headers = { origin }) => fetch(url, { method: 'POST', headers, body });
  const raw = host => new Promise((resolve, reject) => {
    http.get(url, { headers: { host } }, res => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  assert.equal(await raw('devbox:' + port), 403);
  assert.equal(await raw('localhost:1'), 403);
  assert.equal(await raw('box.example.ts.net:' + port), 200);
  assert.equal((await fetch(origin)).status, 404);
  assert.doesNotMatch(await get(), /type="submit"/);

  const first = notes.add({ page: '/pricing?x=<b>&y=2', note: 'Change </li><script>1</script> & ' + 'long '.repeat(60) + 'end' });
  notes.add({ page: '/docs', note: 'Shorten the intro' });
  const write = (...tails) => fs.writeFileSync(notes.file, [...lines, ...tails].join('\n') + '\n');
  const lines = notes.sync().filter(Boolean);
  const closed = '- / · `h1` "title" — closed note <!-- id:zzz --> → done: yes';
  write(closed, '- / · `p` "p" — removed note <!-- id:xxx -->');
  notes.sync();
  write(closed);
  const res = await fetch(url);
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const html = await res.text();
  assert.match(html, /Send 2 open notes to Codex/);
  assert.ok(html.includes('/pricing?x=&lt;b&gt;&amp;y=2'));
  assert.ok(html.includes('&lt;script&gt;1&lt;/script&gt; &amp; ' + 'long '.repeat(60) + 'end'));
  assert.match(html, /Shorten the intro/);
  assert.doesNotMatch(html, /closed note|removed note|<script>1/);
  // Cancel and Close close the tab, except in Terminal Browser: that would stop every pane it shows.
  for (const [userAgent, closes] of [['Chrome/156.0', 1], ['terminal-browser/45.5.0 Chrome/156.0', 0]]) {
    let closed = 0;
    const parts = {}, find = (name) => name === '#copy' ? null : parts[name] ??= {};
    new Function('document', 'window', 'navigator', html.match(/<script nonce[^>]*>([^]*)<\/script>/)[1])(
      { querySelector: find }, { close: () => closed++ }, { userAgent });
    parts['#leave'].onclick();
    assert.equal(closed, closes);
    assert.equal(parts.main.textContent, 'Close this tab to return to the review.');
  }
  const token = form(html);
  for (const headers of [{}, { origin: 'null' }, { origin: 'http://127.0.0.1:4000' }, { origin: 'https://' + host }]) {
    assert.equal((await post(token, headers)).status, 403);
  }
  assert.equal((await post(token + '&target=other')).status, 409);
  notes.edit(first.id, 'Updated');
  assert.equal((await post(token)).status, 409);
  assert.deepEqual(sent, []);

  const stale = form(await get());
  const now = Date.now;
  try {
    Date.now = () => now() + 11 * 60_000;
    assert.equal((await post(stale)).status, 409);
  } finally { Date.now = now; }

  const once = form(await get()), other = form(await get());
  fs.writeFileSync(notes.file, fs.readFileSync(notes.file, 'utf8').replace('done: yes', 'done: edited reply'));
  const results = await Promise.all([once, other, once].map(body => post(body)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409, 409]);
  assert.match(await results.find(r => r.ok).text(), /Queued in Codex/);
  assert.deepEqual(sent, [[]]);
  assert.equal((await post(once)).status, 409);
  reply = async () => ({ ok: false, message: 'Codex is busy.' });
  const failed = await post(form(await get()));
  assert.equal(failed.status, 503);
  assert.match(await failed.text(), /Codex is busy\.[\s\S]*Copy request/);
  reply = async () => { throw new Error('private details'); };
  const error = await (await post(form(await get()))).text();
  assert.match(error, /Check Codex/);
  assert.doesNotMatch(error, /private details/);
  console.log('ok   only a fresh confirmation of the open notes can send, once, to the pinned agent');
} finally {
  handoff?.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
