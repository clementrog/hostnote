// The Rex plugin's helper. init.lua runs it, then shows what it prints: a message, or a list to pick from.
//   plugin.mjs annotate|send <focused block> [picks…]
//   plugin.mjs pane <agent's block> <port>     what runs in the pane beside the agent
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { agentsNear, connectAgent, rex } from './agent.mjs';
import { projectFolder, start, store } from './hostnote.mjs';

const self = fileURLToPath(import.meta.url);
// The Rex app holds its own command. A login shell may not know it.
process.env.PATH += ':/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS';

const exec = promisify(execFile);
// lsof and ps exit with 1 when one of the processes is gone. What they printed still holds.
const out = (tool, ...args) => exec(tool, args, { maxBuffer: 1 << 26 }).then((r) => r.stdout, (e) => e.stdout ?? '');
const inside = (folder, dir) => dir === folder || Boolean(dir?.startsWith(folder + '/'));
const short = (dir) => (inside(os.homedir(), dir) ? '~' + dir.slice(os.homedir().length) : dir);
const get = (port, page) => fetch(`http://localhost:${port}${page}`, { redirect: 'manual', signal: AbortSignal.timeout(1500) });

// `node …/hostnote 3000 --tailnet`, or this file's own pane.
const HOSTNOTE = /[\/ ](?:hostnote(?:\.mjs)?(?: --tailnet)?|plugin\.mjs pane \S+) (\d+)(?: --tailnet)?$/;
// What Terminal Browser leaves running once an agent has looked at a page. It answers with a page too.
const HELPER = /^\S*\/agent-browser[\w.-]*(?: |$)/;

// The processes that listen on TCP: their ports, folder, age in seconds and, for a hostnote, the port it shows.
// `mine`: started from this pane, by the person or the agent.
async function listeners(pane) {
  const found = new Map(), table = new Map();
  let at;
  const [sockets, processes] = await Promise.all([
    out('lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fpn'),
    out('ps', '-axo', 'pid=,ppid=,etime='),
  ]);
  for (const line of processes.split('\n')) {
    const [pid, parent, time = ''] = line.trim().split(/\s+/);
    table.set(pid, { parent, age: time.split(/[-:]/).reverse().reduce((sum, n, i) => sum + n * [1, 60, 3600, 86400][i], 0) });
  }
  for (const line of sockets.split('\n')) {
    if (line[0] === 'p') found.set(line.slice(1), at = { ports: new Set() });
    if (line[0] === 'n') at.ports.add(Number(line.slice(line.lastIndexOf(':') + 1)));
  }
  const pids = [...found.keys()].join(',');
  if (!pids) return [];
  const up = (pid) => (Number(pid) > 1 ? [pid, ...up(table.get(pid)?.parent)] : []);
  const [blocks, folders, commands] = await Promise.all([
    blocksOf(new Set([...found.keys()].flatMap(up))),
    out('lsof', '-a', '-d', 'cwd', '-p', pids, '-Fpn'),
    out('ps', '-ww', '-o', 'pid=,command=', '-p', pids),
  ]);
  for (const line of folders.split('\n')) {
    if (line[0] === 'p') at = found.get(line.slice(1));
    if (line[0] === 'n' && at) at.folder = line.slice(1);
  }
  for (const line of commands.split('\n')) {
    const [, pid, command] = /^\s*(\d+) (.*)$/.exec(line) ?? [];
    if (HELPER.test(command)) found.delete(pid);
    const shows = HOSTNOTE.exec(command)?.[1];
    if (shows && found.has(pid)) found.get(pid).shows = Number(shows);
  }
  for (const [pid, p] of found) {
    p.age = table.get(pid)?.age ?? 0;
    // A Next.js server hides its environment. The command that started it doesn't.
    p.mine = up(pid).map((id) => blocks.get(id)).find(Boolean) === pane;
  }
  return [...found.values()];
}

// The pane each process was started from: it keeps that pane's REX_BLOCK, even once detached.
// ps prints the whole environment, secrets included. Take this one value and let nothing else out.
async function blocksOf(pids) {
  const blocks = new Map();
  for (const line of (await out('ps', '-Eww', '-o', 'pid=,command=', '-p', [...pids].join(','))).split('\n')) {
    const [, pid, block] = /^\s*(\d+) .* REX_BLOCK=(block:[\da-f-]{36})(?: |$)/i.exec(line) ?? [];
    if (pid) blocks.set(pid, block);
  }
  return blocks;
}

// Databases and debuggers listen too. A server that is still compiling the page may be slow to answer.
async function isPage(port) {
  try {
    const res = await get(port, '/');
    res.body?.cancel();
    return (res.status >= 300 && res.status < 400) || /text\/html/i.test(res.headers.get('content-type'));
  } catch (e) {
    return e.name === 'TimeoutError';
  }
}

// This session's servers, newest first, then the rest of the project's, the agent's own folder first.
async function devServers(all, folder, cwd) {
  const near = new Map();
  for (const p of all) {
    if (p.shows || !(p.mine || inside(folder, p.folder))) continue;
    for (const port of p.ports) if (!near.get(port)?.mine) near.set(port, { port, folder: p.folder, mine: p.mine, age: p.age });
  }
  const pages = await Promise.all([...near.keys()].map(isPage));
  const away = (s) => (inside(cwd, s.folder) ? 0 : 1);
  return [...near.values()].filter((_, i) => pages[i])
    .sort((a, b) => b.mine - a.mine || (a.mine && a.age - b.age) || away(a) - away(b) || a.port - b.port);
}

// A hostnote has a second port, for its note box. Only the first one answers with notes here.
async function running(all) {
  const found = await Promise.all(all.filter((p) => p.shows).flatMap((p) => [...p.ports].map(async (port) => {
    try {
      const notes = await (await get(port, '/__hostnote/notes')).json();
      const agent = await (await get(port, '/__hostnote/agent')).json();
      const folder = all.find((s) => s.ports.has(p.shows))?.folder ?? p.folder;
      return { port, shows: p.shows, folder, agent: agent?.label, open: notes.filter((n) => !n.removed && n.reply == null).length };
    } catch {}
  })));
  return found.filter(Boolean).sort((a, b) => a.port - b.port);
}

const project = async (dir) => (await out('git', '-C', dir, 'rev-parse', '--show-toplevel')).trim() || dir;
const hasBrowser = () => process.env.PATH.split(':').some((dir) => fs.existsSync(path.join(dir, 'terminal-browser')));

const beside = (session, block, side, folder, ...command) => rex('split', '-s', session, '-b', block, ...side,
  '--interactive', '-c', folder, '--json', ...(process.env.REX_CLIENT ? ['--env', 'REX_CLIENT'] : []), '--', ...command);

// The focused pane's agent, or the one beside it. With several beside it, only the person can tell.
async function find(block, picks) {
  const near = await agentsNear(block);
  const picked = picks.find((p) => p.startsWith('block:'));
  if (picked) {
    const agent = near.agents.find((a) => a.block === picked);
    return agent ? { ...near, agent } : { answer: { say: 'That agent just closed. Nothing was done.' } };
  }
  if (near.agents.length < 2) return { ...near, agent: near.agents[0] };
  return { answer: {
    title: 'Which agent?',
    items: near.agents.map((a) => ({ id: a.block, title: a.label, subtitle: [short(a.cwd), a.title].filter(Boolean).join(' · '), icon: 'terminal' })),
  } };
}

async function annotate(block, picks) {
  const { answer, session, agent, cwd } = await find(block, picks);
  if (answer) return answer;
  const pane = agent?.block ?? block;
  const own = agent?.cwd ?? cwd ?? os.homedir();
  const folder = await project(own);
  const pick = picks.find((p) => /^(port|review):\d+$/.test(p));
  let port = pick?.startsWith('port:') && Number(pick.slice(5));
  if (!pick) {
    const all = await listeners(pane);
    const [servers, reviews] = await Promise.all([devServers(all, folder, own), running(all)]);
    const mine = servers.filter((s) => s.mine);
    const sure = mine.length ? mine : servers;
    if (sure.length === 1) port = sure[0].port;
    else {
      if (!servers.length && !reviews.length) return { say: `No dev server is running in ${short(folder)}. Start it, then try again.` };
      const away = (r) => (mine.some((s) => s.port === r.shows) ? 0 : inside(folder, r.folder) ? 1 : 2);
      return {
        title: servers.length ? 'Open in Hostnote' : `No dev server in ${short(folder)}. Open a running hostnote?`,
        items: [
          ...servers.map((s) => ({ id: 'port:' + s.port, title: 'localhost:' + s.port, subtitle: short(s.folder), icon: 'globe',
            ...(s.mine && { detail: 'This session' }) })),
          ...reviews.sort((a, b) => away(a) - away(b)).map((r) => ({
            id: 'review:' + r.port,
            title: `Running hostnote on localhost:${r.shows}`,
            subtitle: `${short(r.folder)} · ${r.agent ? `Sends to the ${r.agent} that started it` : 'No agent'}`,
            detail: r.open + ' open',
            icon: 'document',
          })),
        ],
      };
    }
  }
  const browser = hasBrowser();
  if (port) {
    // Always a new hostnote: only then does its Send reach this agent for sure.
    await beside(session, pane, browser ? ['--split=right'] : ['--split=below', '--ratio=20'], folder,
      process.execPath, self, 'pane', pane, String(port));
  } else {
    const url = 'http://localhost:' + pick.slice(7);
    if (browser) await beside(session, pane, ['--split=right'], folder, 'terminal-browser', 'open', url);
    else await rex('open', url);
  }
  return {};
}

async function send(block, picks) {
  const { answer, agent } = await find(block, picks);
  if (answer) return answer;
  if (!agent) return { say: 'There is no agent in this tab.' };
  const folder = await project(agent.cwd);
  const folders = new Set([folder, agent.cwd]);
  for (const p of await listeners(agent.block)) if (!p.shows && p.folder && (p.mine || inside(folder, p.folder))) folders.add(p.folder);
  const files = [...folders].map((dir) => ({ dir, open: store(path.join(dir, '.hostnote.md')).list().filter((n) => n.reply == null).length }))
    .filter((f) => f.open);
  if (!files.length) return { say: `No open notes in ${short(folder)}.` };
  const picked = picks.find((p) => p.startsWith('notes:'))?.slice(6);
  if (files.length > 1 && !picked) {
    return { title: 'Which notes?', items: files.map((f) => ({ id: 'notes:' + f.dir, title: short(f.dir), detail: f.open + ' open', icon: 'document' })) };
  }
  const file = picked ? files.find((f) => f.dir === picked) : files[0];
  if (!file) return { say: 'Those notes are no longer open.' };
  const link = await connectAgent(file.dir, agent.block);
  return { say: link ? (await link.send()).message : `Could not reach ${agent.label} in this tab.` };
}

// This process is the hostnote, and the browser is its child: closing the pane ends both.
async function pane(block, port) {
  const folder = projectFolder(port);
  const agent = await connectAgent(folder, block).catch(() => null);
  const url = 'http://localhost:' + (await start({ target: port, folder, agent, quiet: true })).port;
  const rest = `\nlocalhost:${port} with notes is at ${url}\nClose this pane to stop it.`;
  if (!hasBrowser()) {
    console.log(rest);
    return rex('open', url);
  }
  spawn('terminal-browser', ['open', url], { stdio: 'inherit' }).on('exit', (code) => {
    if (!code) process.exit();
    console.log('Terminal Browser stopped.' + rest);
  });
}

const [action, block, ...rest] = process.argv.slice(2);
if (action === 'pane') await pane(block, Number(rest[0])).catch((e) => console.error('hostnote: ' + e.message));
else {
  const answer = await { annotate, send }[action](block, rest).catch((e) => ({ say: 'hostnote: ' + e.message }));
  console.log(JSON.stringify(answer));
  process.exit();
}
