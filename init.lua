-- hostnote for Rex: "Open in Hostnote…" and "Send Notes to Agent" in the command palette (⇧⌘P).
--
-- In ~/.config/rex/init.lua, with this folder in ~/.config/rex/plugins/hostnote:
--   require("plugins.hostnote").setup()

local M = {}

-- This file's folder, to find plugin.mjs beside it. Rex 1.0 leaves out Lua's usual @ before the path.
local here = debug.getinfo(1, "S").source:match("^@?(.*/)")

-- A notification, or the action's result when it was run with `rex do`.
local function say(ctx, text)
  if ctx.origin == "api" then return { message = text } end
  rex.exec({ "/usr/bin/osascript", "-e", "on run a", "-e", 'display notification (item 1 of a) with title "hostnote"',
    "-e", "end run", "--", text }, { timeout = 5 })   -- "--": text from another Mac is never an option
end

local function quote(s) return "'" .. s:gsub("'", "'\\''") .. "'" end

local function last_line(s) return s:match("([^\n]+)%s*$") or "" end

-- What a command prints. When the tab is on another Mac it runs there, in a terminal that no window shows:
-- rex.exec only runs here, and Rex 1.0 has no other way to read what a command printed there.
local function output(ctx, command)
  if not ctx.server then
    -- Rex runs actions with a bare PATH. The login shell knows where node is.
    local r, err = rex.exec({ os.getenv("SHELL") or "/bin/zsh", "-ilc", command },
      { timeout = 25, env = { REX_CLIENT = ctx.client_id or false } })
    return r and r.stdout, r and r.stderr or err
  end
  local b, err = rex.session.new_block{ flavor = "com.superlogical.terminal.shell", options = {
    command = { "/bin/sh", "-c", '"${SHELL:-/bin/zsh}" -ilc "$1"; echo; echo hostnote-end', "hostnote", command },
    exit = { on_completion = false }, size = { columns = 400, rows = 100 } } }
  if not b then return nil, err end
  local text, ended = ""
  for _ = 1, 200 do
    rex.exec({ "/bin/sleep", "0.1" })
    local r = rex.block.call("com.superlogical.terminal", "format", { block_id = b.block_id, trim = true, unwrap = true })
    text, ended = ((r and r.content) or ""):gsub("%s*hostnote%-end%s*$", "")
    if ended > 0 then break end
  end
  rex.call("block.close", { session_id = ctx.session_id, block_id = b.block_id })
  return text, text
end

-- plugin.mjs does the work. It answers with a message, or with a list: the pick goes in its next run.
local function run(name, ctx)
  if not ctx.block_id then return say(ctx, "Focus your agent's tab first.") end
  local plugin = ctx.server and '"${XDG_CONFIG_HOME:-$HOME/.config}/rex/plugins/hostnote/plugin.mjs"' or quote(here .. "plugin.mjs")
  local command = "node " .. plugin .. " " .. name .. " " .. quote(ctx.block_id)
  while true do
    local text, err = output(ctx, command)
    local ok, answer = pcall(rex.json.decode, last_line(text or ""))
    if not ok or type(answer) ~= "table" then
      err = err or ""
      return say(ctx, "Could not run hostnote" .. (ctx.server and " on the Mac that has this tab. Is the plugin there too? " or ". ")
        .. (err:match("%f[%a]%a*Error: [^\n]*") or last_line(err)))
    end
    if not answer.items then return answer.say and say(ctx, answer.say) end
    local pick, why = rex.ui.pick{ title = answer.title, items = answer.items }
    if pick == nil then
      if why ~= "cancelled" and why ~= "timeout" then return say(ctx, "Rex could not show the list. Update Rex, then try again.") end
      return
    end
    command = command .. " " .. quote(pick)
  end
end

function M.setup()
  rex.action{
    name = "hostnote_annotate",
    title = "Open in Hostnote…",
    description = "Your dev server with notes, in a pane beside the agent",
    category = "Agents",
    keywords = "hostnote annotate notes review feedback browser dev server localhost",
    run = function(ctx) return run("annotate", ctx) end,
  }
  rex.action{
    name = "hostnote_send",
    title = "Send Notes to Agent",
    description = "Ask the agent in this tab to act on the open notes",
    category = "Agents",
    keywords = "hostnote annotate notes review feedback localhost",
    run = function(ctx) return run("send", ctx) end,
  }
end

return M
