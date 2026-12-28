// The app can read its own overlay. Confirmation gets its own origin, with no CORS or cookies.
import http from 'node:http';
import { randomUUID, createHash } from 'node:crypto';
import { listen } from './hostnote.mjs';

const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const snapshot = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const copy = 'Read my feedbacks and fix. In .hostnote.md, act on each note with no → reply. Append " → done: what changed" or " → ask: question". Never delete a line.';

function page(res, status, title, body = '', action = '') {
  const nonce = randomUUID();
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-resource-policy': 'same-origin',
    'referrer-policy': 'same-origin',
    'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'`,
  });
  res.end(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} · Hostnote</title>
<style nonce="${nonce}">
  :root { color-scheme: light dark; --muted: light-dark(#626262,#aaa); --line: light-dark(#e4e4e4,#383838) }
  body { margin: 0 auto; max-width: 32rem; padding: clamp(24px,9vh,90px) 20px; font: 16px/1.45 system-ui,sans-serif;
    background: light-dark(#fff,#1e1e1e); color: light-dark(#1e1e1e,#f2f2f2); overflow-wrap: anywhere }
  header { font-size: 15px; font-weight: 650; letter-spacing: -.03em }
  header::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #f5ad1a; margin-right: 7px }
  h1 { font-size: 24px; line-height: 1.25; letter-spacing: -.03em; margin: 24px 0 10px }
  p, small { color: var(--muted); font-size: 14px; margin: 0 }
  ul { padding: 0; margin: 24px 0; list-style: none; border-top: 1px solid var(--line) }
  li { padding: 14px 0; border-bottom: 1px solid var(--line); white-space: pre-wrap }
  small { display: block; margin-top: 3px }
  footer { margin-top: 24px; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px }
  button { font: 600 15px system-ui; color: inherit; background: transparent; padding: 10px 18px; min-height: 44px;
    cursor: pointer; border: 1px solid var(--line); border-radius: 24px }
  button:last-child { background: #f7c566; color: #372509; border-color: transparent }
  button:hover { box-shadow: inset 0 0 0 1px currentColor }
  kbd { display: inline-block; min-width: 20px; margin: 0 -6px 0 8px; border-radius: 5px; box-shadow: inset 0 0 0 1px; font: 500 13px/20px system-ui; opacity: .65 }
  @media (hover: none) { kbd { display: none } }
  textarea { box-sizing: border-box; width: 100%; padding: 12px; margin-top: 16px; border-radius: 6px; border: 1px solid var(--line); font: inherit }
</style>
<header>hostnote</header>
<main><h1>${escape(title)}</h1>
<form method="post">
${body}
<footer><button id="leave" type="button">${action && status === 200 ? 'Cancel' : 'Close'}</button>${action}</footer>
</form></main>
<script nonce="${nonce}">
  document.querySelector('#leave').onclick = () => {
    // Terminal Browser 0.19 stops, with every pane it shows, after a page closes itself (its issue 248).
    if (!navigator.userAgent.includes('terminal-browser/')) window.close();
    document.querySelector('main').textContent = 'Close this tab to return to the review.';
  };
  const form = document.querySelector('form'), submit = document.querySelector('button[type=submit]');
  form.onsubmit = () => {
    document.querySelector('#leave').disabled = true;
    submit.disabled = true;
    submit.textContent = 'Sending…';
  };
  // Return sends, from half a second after the page comes to the front. The app can open this page
  // while someone types or holds Return: every key starts the half second again.
  if (submit) {
    let ready;
    const wait = () => { ready = performance.now() + 500; };
    wait();
    document.addEventListener('visibilitychange', wait);
    window.addEventListener('focus', wait);
    document.addEventListener('keydown', e => {
      const early = e.repeat || e.timeStamp < ready;
      wait();
      if (e.key !== 'Enter' || early || submit.disabled || document.activeElement !== document.body) return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) form.requestSubmit(submit);
    });
  }
  const button = document.querySelector('#copy');
  if (button) button.onclick = () => {
    document.querySelector('textarea').select();
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Copy the selected text';
  };
</script></html>`);
}

export async function startHandoff({ agent, notes, hosts, tsName }) {
  if (!agent || !hosts.length) return null;
  const path = '/' + randomUUID();
  const names = new Set(hosts.map(host => host.includes(':') ? new URL('http://[' + host + ']').hostname : host));
  if (names.has('127.0.0.1')) names.add('localhost');
  if (tsName) names.add(tsName.toLowerCase());
  const pending = new Map();
  const open = () => notes.list().filter(n => !n.removed && n.reply == null);
  const review = '<a href="' + path + '">Review open notes</a>';
  let port = 0, sending = false;

  async function handle(req, res) {
    const host = req.headers.host?.toLowerCase();
    if (!host?.endsWith(':' + port) || !names.has(host.slice(0, host.lastIndexOf(':')))) return page(res, 403, 'Unknown host');
    if (req.url !== path) return page(res, 404, 'Open Send from Hostnote');
    if (req.method === 'GET') {
      if (sending) return page(res, 409, 'Already sending to ' + agent.label);
      const rows = open();
      if (!rows.length) return page(res, 200, 'No open notes');
      const token = randomUUID();
      if (pending.size >= 32) pending.delete(pending.keys().next().value);
      pending.set(token, { host, batch: snapshot(rows), expires: Date.now() + 10 * 60_000 });
      const list = rows.map(n => `<li>${escape(n.note)}<small>${escape(n.page)}</small></li>`).join('');
      return page(res, 200, `Send ${rows.length} open note${rows.length === 1 ? '' : 's'} to ${agent.label}?`,
        `<p>This asks ${escape(agent.label)} to read .hostnote.md and make the changes.</p>
         <ul>${list}</ul><input type="hidden" name="confirm" value="${token}">`,
        `<button type="submit" aria-keyshortcuts="Enter">Send to ${escape(agent.label)}<kbd aria-hidden="true">↵</kbd></button>`);
    }
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host) return page(res, 403, 'Open Send from Hostnote');
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 64) return page(res, 400, 'Invalid confirmation');
    }
    const token = /^confirm=([a-f0-9-]{36})$/.exec(body)?.[1];
    const view = pending.get(token);
    if (!view || view.host !== host || view.expires <= Date.now()) {
      return page(res, 409, 'This confirmation is no longer valid', review);
    }
    pending.delete(token);
    if (snapshot(open()) !== view.batch) return page(res, 409, 'The open notes changed', review);

    // Invalidate every other tab before yielding. A timeout must not free a still-busy sender.
    pending.clear();
    sending = true;
    const unknown = { ok: false, message: 'Check ' + agent.label + ' before retrying. Hostnote couldn’t confirm delivery.' };
    let timer;
    const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(unknown), 30_000); });
    const delivery = Promise.resolve().then(() => agent.send()).catch(() => unknown).finally(() => {
      clearTimeout(timer);
      sending = false;
    });
    const result = await Promise.race([delivery, timeout]);
    if (result.ok) return page(res, 200, result.message, '<p>You can return to the review to see replies.</p>');
    return page(res, 503, result.message,
      `<p>You can paste this request into the original session.</p><textarea readonly aria-label="Request" rows="5">${copy}</textarea>`,
      '<button id="copy" type="button">Copy request</button>');
  }

  const servers = [];
  const close = () => { for (const s of servers) { s.close(); s.closeAllConnections(); } };
  try {
    for (const host of hosts) {
      const server = http.createServer((req, res) => handle(req, res).catch(() => res.destroy()));
      if (!await listen(server, port, host)) { close(); return null; }
      servers.push(server);
      port = server.address().port;
    }
  } catch { close(); return null; }
  return {
    info(hostHeader) {
      const name = hostHeader?.toLowerCase().replace(/:\d+$/, '');
      return names.has(name) ? { label: agent.label, url: `http://${name}:${port}${path}` } : null;
    },
    close,
  };
}
