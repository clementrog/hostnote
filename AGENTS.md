# Hostnote

Last reviewed: 2026-12-20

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
- Test on a real iPhone before claiming iPhone support
