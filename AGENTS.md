# Hostnote

Last reviewed: 2026-12-30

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
- Send is direct: one click or S, no confirmation. Clément chose this on 2026-12-28. What makes it safe is that the notes are the person's own words, so protect the notes, not Send
- Only the note box (`box.html`, a frame on a second port) adds, edits, answers, reopens, deletes or puts back a note, or sends. The page's origin reads, and closes notes whose reply is `→ done`. Never give it more, and never pass it the note box's `x-hostnote` value or the private link's secret
- What the page gives to a note goes through `fromPage`, in the box and again on the server. The box shows the line's place exactly as it is written
- With `--tailnet`, a device writes and sends only once it has opened the private link. The server remembers its Tailscale address, never a header or a cookie
- Known limits, accepted: the page can send early, misreport what was clicked, or open the box while someone types in the app. Safari and Firefox can't tell when the box is covered. Keep the README's "Is it safe?" true to all of this
- `/send` takes no body and no option. The text of the request and the session are fixed on the server, and a send that may have arrived is never retried by itself
- Test on a real iPhone before claiming iPhone support
