# Hostnote

Last reviewed: 2026-12-28

## What this is

Hostnote is a dependency-free local CLI for reviewing a running web page. It saves each note on one line in `.hostnote.md`.

## Goals

| Horizon | Goal | Who does what |
|---|---|---|
| Now | Let reviewers work with any agent | The reviewer chooses when to send notes and approve fixes. The agent replies in the file |

## Non-goals

- Never require Rex to leave notes or review replies
- Never let the web API accept a custom prompt or choose a destination session

## Context agents need

- Keep existing Markdown formats and keyboard controls working
- `init.lua` and `plugin.mjs` are the optional Rex plugin. It picks the agent's pane on this Mac, never through the web API
- Send is direct: one click or S, no confirmation. Clément chose this on 2026-12-28, knowing what it means: any script on the reviewed page, and with `--tailnet` anyone who can open it, can write notes and have the agent act on them. Hostnote is for apps you trust. Keep the README's "Is it safe?" saying so
- `/__hostnote/send` takes no body and no option. The text of the request and the session are fixed on the server, and a send that may have arrived is never retried by itself
- Test on a real iPhone before claiming iPhone support
