# Herdr Claude usage

Two Herdr mods that show how much of your Claude plan you have used, and what is filling each agent's context window.

![The claude-quick panel on the left, the claude-usage popup on the right](preview.png)

- `claude-usage` is a popup. It shows the 5-hour and weekly limits with when they reset, whether you are ahead of or behind pace, a bar chart of each day this week, and a breakdown of each Claude agent's context: system prompt, tools, CLAUDE.md, your messages, tool results and so on.
- `claude-quick` is a small sidebar panel with the two limit bars. Click it to open the popup.

Each mod folder has a `RECIPE.md` that describes it in enough detail to rebuild it.

## What you need

- The Herdr desktop app, 0.1.20 or later.
- Claude Code on a Pro or Max plan. With an API key there are no plan limits to show, so only the context breakdown works.
- `jq` and `python3`.

Tested on Linux.

## Install

1. Copy both folders into Herdr's mods folder:
   ```
   cp -r mods/claude-usage mods/claude-quick ~/.config/herdr-app/mods/
   ```
   If you already have a mod with either name, rename the new folder.
2. Point Claude Code's status line at the script. In `~/.claude/settings.json`:
   ```json
   "statusLine": { "type": "command", "command": "~/.config/herdr-app/mods/claude-usage/statusline-usage.sh" }
   ```
   If you already use a status line script, copy the `HC_TERMINAL_ID` block from the top of `statusline-usage.sh` into yours instead. That block is the part the mods need.
3. Open the popup from Herdr's command palette by typing "Claude usage".
4. To get the sidebar panel, add a block to your layout file:
   ```json
   { "id": "claude-limits", "type": "block", "content": { "mod": "claude-quick" }, "size": { "px": 150 } }
   ```

The numbers appear after a Claude agent started from Herdr sends its next reply. Agents started outside Herdr don't show up.

## What they read and run

The status line script writes one small JSON file per Herdr terminal to `~/.claude/state/herdr-usage/`. It also adds a line to `~/.claude/state/herdr-usage-log.csv` every 10 minutes, which feeds the daily chart. Set `USAGE_LOG` to put that file somewhere else.

The popup runs `ctx.py` on the agent's transcript to split the context into parts. The total is exact. The split is an estimate.

Neither mod uses the network.

## Licence

MIT.
