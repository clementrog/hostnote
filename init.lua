-- hostnote for Rex: "Annotate Localhost…" and "Send Notes to Agent" in the command palette (⇧⌘P).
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
    "-e", "end run", text }, { timeout = 5 })
end

local function quote(s) return "'" .. s:gsub("'", "'\\''") .. "'" end

local function last_line(s) return s:match("([^\n]+)%s*$") or "" end

-- plugin.mjs does the work. It answers with a message, or with a list: the pick goes in its next run.
local function run(name, ctx)
  if ctx.server then return say(ctx, "This tab runs on another Mac. Run this from a Rex window on that Mac.") end
  if not ctx.block_id then return say(ctx, "Focus your agent's tab first.") end
  local command = "exec node " .. quote(here .. "plugin.mjs") .. " " .. name .. " " .. quote(ctx.block_id)
  while true do
    -- Rex runs actions with a bare PATH. The login shell knows where node is.
    local r, err = rex.exec({ os.getenv("SHELL") or "/bin/zsh", "-ilc", command },
      { timeout = 25, env = { REX_CLIENT = ctx.client_id or false } })
    local answer = r and rex.json.decode(last_line(r.stdout))
    if type(answer) ~= "table" then
      return say(ctx, "Could not run hostnote. " .. (r and (r.stderr:match("%f[%a]%a*Error: [^\n]*") or last_line(r.stderr)) or err or ""))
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
    title = "Annotate Localhost…",
    description = "Your dev server with notes, in a pane beside the agent",
    category = "Agents",
    keywords = "hostnote notes review feedback browser dev server localhost",
    run = function(ctx) return run("annotate", ctx) end,
  }
  rex.action{
    name = "hostnote_send",
    title = "Send Notes to Agent",
    description = "Ask the agent in this tab to act on the open notes",
    category = "Agents",
    keywords = "hostnote notes review feedback localhost",
    run = function(ctx) return run("send", ctx) end,
  }
end

return M
