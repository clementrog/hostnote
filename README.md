<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/clementrog/hostnote/main/docs/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/clementrog/hostnote/main/docs/icon.png" width="112" alt="" />
  </picture>
</p>

<h1 align="center">hostnote</h1>

<p align="center">
  <a href="https://github.com/RichardLitt/standard-readme"><img src="https://img.shields.io/badge/readme%20style-standard-brightgreen.svg?style=flat-square" alt="standard-readme compliant" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="License: MIT" /></a>
</p>

<p align="center">Point at what's wrong on your running app. Your coding agent fixes it.</p>

<p align="center">
  <img src="docs/demo.gif" width="100%" alt="Leaving notes on a running page, then the agent clearing them" />
</p>

hostnote puts a notes layer on your local dev server. Click an element, select some text or draw a box, and type what's wrong. Your agent gets the exact spot, not your best description of it.

Each note is one line in `.hostnote.md`. Say "Read my feedbacks and fix": the agent makes each change and writes its reply at the end of the line. The note turns green on the page, or blue when the agent has a question, and stays there until you approve it.

- **Any stack.** hostnote is a proxy in front of your dev server. Nothing to install in your app, and hot reload keeps working.
- **Any agent.** Claude Code, Codex, or any agent that can read a file in your project.
- **Exact spots.** Each note carries the page, a CSS selector, and the text you selected or the box you drew.
- **Your other computers.** With `--tailnet`, open the page from any computer on your Tailscale network.
- **Local.** No account, no browser extension, no outside service. The notes are a Markdown file you can edit yourself.

## Install

Needs Node.js 22.15 or later. No dependencies.

```sh
npx hostnote 3000
```

Or install it once with `npm install --global hostnote`.

## Usage

### CLI

Start your dev server, then run hostnote with its port:

```sh
$ hostnote 3000
hostnote: localhost:3000 with notes at http://localhost:4000
notes: ~/code/my-app/.hostnote.md
```

Open the URL it prints instead of your dev server's. Add `--tailnet` to also serve it on your Tailscale address, under the machine's MagicDNS name.

### Keys

| Key | What it does |
|---|---|
| C | A note on the selected text. With nothing selected: click an element, or drag a box. |
| ⌥-click / ⌥-drag | A C note, without pressing C first. |
| W | A layout note: click an element, or drag a box. The line adds its size and position, and the window's size. |
| A | Something to add: click the edge it goes on, or drag an area. |
| N / ⇧N | Next / previous note. |
| Escape | Cancel. |

Select some text and an **Add note** button shows above it: click it, or press C.

Click a mark to open its note with the cursor at the end of the text. Return saves. The keys do nothing while you type in a field of the page.

Once the agent has replied, **Approve** removes the line and **Reopen** makes the note open again. A line that leaves the file any other way stays on the page as removed, with **Put back**, until you stop hostnote.

The count at the bottom right, such as `3 open · 2 to check`, covers every page. Click it to list every note. The check on a row approves it and **Approve all** approves every done note, with a few seconds to undo.

### Tell your agent

Add this to your `AGENTS.md` or `CLAUDE.md`:

```md
When I say "Read my feedbacks and fix", read `.hostnote.md` and act on each line with no `→` reply. Then append ` → done: what changed` to the end of that line, or ` → ask: your question` if you could not do it or are unsure. Never delete a line.
```

A note looks like this:

```md
- /pricing · `main > div:nth-of-type(2)` "Team plan $12 per seat" — too much space <!-- id:p0q1 --> → done: 48px of padding, was 96
```

Don't want notes in git? Add `.hostnote.md` to your `.gitignore`.

## Is it safe?

hostnote listens on `127.0.0.1` only, plus your Tailscale address with `--tailnet`. It refuses requests under unknown domain names, which blocks DNS rebinding, and other sites cannot read or write your notes. To load its script, it drops the page's Content-Security-Policy header, so don't use it to judge your CSP.

## Contributing

Questions, bugs and pull requests are welcome in [issues](https://github.com/clementrog/hostnote/issues). `npm test` runs the checks, with headless Chrome for the page layer.

## License

[MIT](LICENSE) © clementrog
