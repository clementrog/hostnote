// Run separately. Stand in for every command, including Rex. Never send input to a real pane.
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hostnote-agent-'));
const block = 'block:11111111-2222-3333-4444-555555555555';
const session = 'session:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const thread = 'f7dce332-b062-4144-993e-f94a0fb71392';
const folder = path.join(dir, 'My app');
const sent = [];
let pane = { name: 'codex', app: 'codex', multiple: true };

function command(tool, args) {
  const { name, app, pid = 42, status = 'idle' } = pane;
  if (tool === 'lsof') {
    const locks = path.join(dir, 'thread-writer-locks');
    if (args.includes('-Fn')) {
      assert.deepEqual(args, ['-nP', '-p', String(pid), '-Fn']);
      const second = pane.multiple || (sent.length && pane.switched);
      const other = pane.switched ? path.join(dir, 'other-account', 'thread-writer-locks') : locks;
      return 'p' + pid + '\nfcwd\nn/private/tmp/project\nf9\nn/private/tmp/cache.lock\nf31\nn' +
        path.join(locks, thread + '.lock') + '\n' +
        (second ? 'f52\nn' + path.join(other, block.slice(6) + '.lock') + '\n' : '');
    }
    assert.deepEqual(args, ['-nP', '-a', '-p', String(pid), '-t', path.join(locks, thread + '.lock')]);
    return pane.lock || pid;
  }
  if (tool === 'codex') {
    if (pane.failed) throw new Error('private error');
    if (pane.queueError) throw pane.queueError;
    sent.push(args);
    return '';
  }
  assert.equal(tool, 'rex');
  assert.equal(args.shift(), '--autostart=false');
  if (args[1] === 'inspect') {
    assert.deepEqual(args, ['block', 'inspect', block, '--json']);
    return { block: { block_id: pane.block || block, owner: pane.device }, session_id: pane.session || session };
  }
  assert.deepEqual(args.splice(0, 6), ['block', 'call', '-s', pane.session || session, '-b', block]);
  const owner = { pid, name };
  switch (args[0]) {
    case 'process': return { foreground: owner };
    case 'program_status': return { records: app ? [{ app, owner: pane.owner || owner, state: sent.length && pane.after || status }, ...(pane.more || [])] : [] };
    case 'modes': return { modes: [{ name: 'bracketed_paste', set: true }] };
    case 'format': return { id: 7, total: 2000000, content: 'old text' };
    case 'blob_read': {
      assert.deepEqual(JSON.parse(args[1]), { id: 7, offset: 2000000 - 8192 });
      const rule = '─'.repeat(120);
      const text = sent.length ? sent[0].slice(6, -6) + (pane.extra || '') : pane.draft || '';
      const wrapped = text.length > 118 ? text.slice(0, 118) + '\n  ' + text.slice(118) : text;
      let data = (pane.above || '') + rule + '\n❯\u00a0' + wrapped + '\n' + rule + '\n  ' + (pane.foot || '? for shortcuts');
      if (name === 'codex' && pane.framed) {
        // Codex 0.177.3, at 80 columns and at 56.
        const [status, hint] = pane.narrow ? ['·\n  master', ''] : ['· master', ' · ? for shortcuts'];
        data = rule + '\n› ' + (wrapped || 'Ask Codex to do anything') + '\n' + rule + '\n  GPT-6.1-Sol low · Context 1% used · weekly 100% left ' + status +
          '\n  ' + (wrapped && !pane.menu ? '' : '← for agents' + hint) + '          ⚠ 3 warnings · f2 to view';
      } else if (name === 'codex') {
        const hints = wrapped ? '' : '← for agents · ? for shortcuts';
        data = '\n› ' + (wrapped || 'Ask Codex to do anything') + '\n\n  GPT-6.3-Astra ' + (pane.offline
          ? 'default · /private/tmp/agent-preview\n  ' + hints
          : 'xhigh · Context 34% used · weekly 58% left · main ·\n  Main [default]\n  ' + hints + '          ⚠ 5 warnings · f2 to view');
      } else if (name.startsWith('grok')) {
        data = '╭' + rule + '╮\n│ ❯ ' + wrapped.replace('\n', ' │\n│ ') + ' │\n╰───── Grok 4.6 (high) · plan ─╯\n\n     [stable]  ';
      } else if (name === 'agy') {
        data = rule + '\n> ' + (wrapped || 'Auto mode: edits & safe commands auto-approved (shift+tab to cycle)') + '\n' + rule +
          '\n' + (wrapped ? '' : '? for shortcuts') + '                                      auto · Gemini Neon · high';
      } else if (name === 'antigravity') {
        data = rule + '\n> ' + (wrapped || 'Plan mode: research & plan only (shift+tab to cycle)') + '\n' + rule + '\nplan · Gemini Neon · high';
      }
      return { id: 7, eof: true, data: pane.screen || data };
    }
    case 'write': {
      const { data } = JSON.parse(args[1]);
      sent.push(data);
      return { bytes_written: Buffer.byteLength(data) };
    }
    default: assert.fail('Unexpected Rex command');
  }
}

try {
  Object.assign(process.env, { PATH: dir, CODEX_HOME: dir, CODEX_THREAD_ID: thread, CLAUDE_CONFIG_DIR: dir });
  childProcess.execFile = (tool, args, options, done) => {
    const result = command(tool, args);
    done(null, { stdout: tool === 'lsof' ? String(result) : JSON.stringify(result) });
  };
  syncBuiltinESMExports();
  const { connectAgent } = await import('./agent.mjs');
  delete process.env.REX_BLOCK;
  assert.equal(await connectAgent(folder), null);
  process.env.REX_BLOCK = block;
  assert.equal(await connectAgent(dir + '\rwhoami'), null);
  const codex = await connectAgent(folder);
  assert.equal(codex.label, 'Codex');
  for (const change of [{ pid: 43 }, { owner: { pid: 7, name: 'codex' } }, { block: 'other' },
    { lock: 43 }, { status: 'blocked' }, { status: 'error' }, { failed: true }]) {
    pane = { name: 'codex', app: 'codex', ...change };
    const result = await codex.send();
    assert.equal(result.ok, false);
    assert.equal(result.busy, !!change.status, 'only a busy session is waited for');
    assert.ok(!result.message.includes('private error'));
  }
  assert.deepEqual(sent, []);
  pane = { name: 'codex', app: 'codex', status: 'working', multiple: true };
  const both = await Promise.all([codex.send(), codex.send()]);
  assert.deepEqual(both.map(r => r.ok), [true, false]);
  const prompt = sent[0][4];
  assert.ok(prompt.startsWith('Read my feedbacks and fix') && prompt.includes(path.join(folder, '.hostnote.md')));
  assert.deepEqual(sent, [['queue', '--thread', thread, '--message', prompt]]);
  console.log('ok   only the original live Codex thread, one queue request per click');

  sent.length = 0;
  const paste = '\x1b[200~' + prompt + '\x1b[201~';
  const queueError = { code: 1, stdout: '', stderr:
    'WARNING: proceeding, even though we could not create PATH aliases: Operation not permitted (os error 1)\n' +
    'Error: failed to start embedded app server: Operation not permitted (os error 1)\n' };
  const started = () => { pane = { name: 'codex', app: 'codex' }; return connectAgent(folder); };
  for (const change of [{ multiple: true }, { status: 'working' }, { draft: 'unfinished' }, { screen: 'Allow this command?' },
    { queueError: { ...queueError, killed: true } }, { queueError: { ...queueError, stdout: 'possibly queued' } }]) {
    const codex = await started();
    pane = { name: 'codex', app: 'codex', queueError, ...change };
    const result = await codex.send();
    assert.equal(result.ok, false);
    assert.equal(result.busy, !!(change.status || change.draft || change.screen));
    assert.deepEqual(sent, []);
    if (!result.busy) continue;
    // Free again: it is typed, and the queue that was refused is not asked twice.
    assert.equal((await codex.look()).busy, true);
    pane = { name: 'codex', app: 'codex', queueError: { ...queueError, killed: true } };
    assert.equal((await codex.look()).ok, true);
    assert.deepEqual(sent, [], 'looking types nothing');
    assert.equal((await codex.send()).ok, true);
    assert.deepEqual(sent, [paste, '\r']);
    sent.length = 0;
  }
  for (const change of [{ after: 'working' }, { switched: true }]) {
    sent.length = 0;
    const codex = await started();
    pane = { name: 'codex', app: 'codex', queueError, ...change };
    const { ok, busy, message } = await codex.send();
    assert.deepEqual([ok, busy, message], [false, false, 'Couldn’t confirm it arrived. Check Codex first.']);
    assert.deepEqual(sent, [paste]);
  }
  for (const offline of [false, true]) {
    sent.length = 0;
    const codex = await started();
    pane = { name: 'codex', app: 'codex', queueError, offline };
    assert.equal((await codex.send()).ok, true);
    assert.deepEqual(sent, [paste, '\r']);
  }
  console.log('ok   terminal fallback requires an idle Codex prompt and one conversation before paste and Return');

  // The Rex plugin picks the pane. Codex then gives no thread ID, and two locks is normal for one conversation.
  delete process.env.REX_BLOCK;
  delete process.env.CODEX_THREAD_ID;
  for (const narrow of [false, true]) {
    sent.length = 0;
    pane = { name: 'codex', app: 'codex', multiple: true, framed: true, narrow };
    const picked = await connectAgent(folder, block);
    assert.equal((await picked.send()).message, 'Sent to Codex.');
    assert.deepEqual(sent, [paste, '\r']);
    sent.length = 0;
    for (const change of [{ status: 'working' }, { status: 'blocked' }, { pid: 43 }, { block: 'other' }, { draft: 'unfinished' },
      { menu: true, draft: 'unfinished' }, { screen: '› 1. Trust and continue' }]) {
      pane = { name: 'codex', app: 'codex', framed: true, narrow, ...change };
      assert.equal((await picked.send()).ok, false);
      assert.deepEqual(sent, []);
    }
    for (const change of [{ extra: 'new input' }, { after: 'working' }, { menu: true }]) {
      sent.length = 0;
      pane = { name: 'codex', app: 'codex', framed: true, narrow, ...change };
      assert.equal((await picked.send()).ok, false);
      assert.deepEqual(sent, [paste]);
    }
  }
  assert.equal(await connectAgent(folder), null);
  process.env.REX_BLOCK = block;
  process.env.CODEX_THREAD_ID = thread;
  console.log('ok   a pane the Rex plugin picked: Codex gets the request typed, or nothing when busy or replaced');

  sent.length = 0;
  fs.mkdirSync(path.join(dir, 'sessions'));
  const claudeSession = sessionId => fs.writeFileSync(path.join(dir, 'sessions/42.json'), JSON.stringify({ pid: 42, sessionId }));
  claudeSession(thread);
  pane = { name: 'claude', app: 'claude-code' };
  const claude = await connectAgent(folder);
  claudeSession(block.slice(6));
  assert.equal((await claude.send()).busy, false);
  claudeSession(thread);
  pane.status = 'working';
  assert.equal((await claude.send()).busy, true);
  pane.status = 'idle';
  pane.draft = 'unfinished';
  assert.equal((await claude.send()).busy, true);
  delete pane.draft;
  assert.equal((await claude.look()).ok, true);
  assert.deepEqual(sent, []);
  for (const change of [{ after: 'blocked' }, { extra: 'new input' }]) {
    sent.length = 0;
    pane = { name: 'claude', app: 'claude-code', ...change };
    assert.equal((await claude.send()).ok, false);
    assert.deepEqual(sent, [paste]);
  }
  // A permission asked by one of its own agents is Claude's to wait for. A dev server left running or a hook's mark is not.
  sent.length = 0;
  pane = { name: 'claude', app: 'claude-code', more: [{ id: 'a1', app: 'claude-code', state: 'blocked' }] };
  assert.equal((await claude.send()).busy, true);
  assert.deepEqual(sent, []);
  // While that server runs, Claude Code itself says it works. Its screen says if its turn is over. Lines from 2.1.358.
  const over = '⏺ Shall I go on?\n\n✻ Crunched for 14m 18s · done 8:27 PM · 2 shells\n  still running\n\n\n';
  const spinner = '⏺ Ran it.\n\n✻ Crunched for 3s\n\n❯ And now?\n\n✻ Spinning… (19s · ↓ 2.0k tokens)\n  ⎿  Tip: Use /memory\n\n';
  for (const change of [{ above: spinner }, { above: '⏺ Shall I go on?\n\n' }, { above: over, foot: '⏵⏵ auto mode on · esc to interrupt' }, { above: over, draft: 'unfinished' },
    ...['       Jump to bottom ↓', ' '.repeat(30) + '1 new message · fn+↓ to scroll', '❯ Read  Jump to bottom ↓ ix. In'].map(l => ({ above: over.trimEnd() + '\n' + l + '\n\n' }))]) {
    sent.length = 0;
    pane = { name: 'claude', app: 'claude-code', status: 'working', ...change };
    assert.equal((await claude.send()).busy, true);
    assert.deepEqual(sent, []);
  }
  for (const [status, above] of [['idle'], ['done'], ['working', over], ['working', over + '※ recap: The header is done.\n  Next: the footer.\n\n' + ' '.repeat(60) + '◐ medium · /effort\n']]) {
    sent.length = 0;
    pane = { name: 'claude', app: 'claude-code', status, above, more: [{ id: 'b1', app: 'claude-code', state: 'working' }, { id: 'you', app: 'turn-signal', state: 'blocked' }] };
    assert.equal((await claude.send()).ok, true);
    assert.deepEqual(sent, [paste, '\r']);
  }
  sent.length = 0;
  pane = { name: 'claude', app: 'claude-code' };
  assert.equal((await claude.send()).ok, true);
  assert.deepEqual(sent, [paste, '\r']);
  console.log('ok   Claude keeps its own conversation, drafts and permission prompts');

  // Rex's owner of a pane is the device that types in it: none, or another one each time Rex opens on a phone or a second Mac.
  // A tab can move to another Rex session too, and its pane keeps its ID.
  pane = { name: 'claude', app: 'claude-code', device: 'client:mac' };
  const moved = await connectAgent(folder);
  for (const change of [{ device: 'client:phone' }, { device: undefined }, { session: 'session:' + thread }]) {
    sent.length = 0;
    pane = { name: 'claude', app: 'claude-code', ...change };
    assert.equal((await moved.send()).message, 'Sent to Claude Code.');
    assert.deepEqual(sent, [paste, '\r']);
  }
  console.log('ok   the same agent is found when Rex opens on another device, or its tab moves to another session');

  for (const [name, label] of [['grok-1.0.112-macos-aarch64', 'Grok'], ['antigravity', 'agy'], ['agy', 'agy']]) {
    sent.length = 0;
    pane = { name };
    const agent = await connectAgent(folder);
    assert.equal(agent.label, label);
    pane.screen = 'Do you trust this workspace?';
    assert.equal((await agent.send()).ok, false);
    delete pane.screen;
    pane.draft = 'unsent draft';
    assert.equal((await agent.send()).ok, false);
    assert.deepEqual(sent, []);
    delete pane.draft;
    assert.equal((await agent.send()).ok, true);
    assert.deepEqual(sent, [paste, '\r']);
    console.log('ok   ' + label + (name === 'agy' ? ' (auto)' : ' (plan)') + ' needs its empty prompt and the full pasted request');
  }

  pane = { name: 'zsh' };
  assert.equal(await connectAgent(folder), null);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
