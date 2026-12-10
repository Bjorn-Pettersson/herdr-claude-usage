# Herdr Claude usage

Two mods for the Herdr desktop app that show your Claude Code limits and context use.

| Mod | What it is |
| --- | --- |
| `claude-usage` | Popup with the account's 5-hour and weekly limits, a pace marker, a daily chart, and what each Claude agent's context holds. |
| `claude-quick` | Slim sidebar panel with the two limit meters and the focused agent's context. Click opens `claude-usage`. |

Each folder has a `RECIPE.md`, the brief to rebuild the mod from scratch. For a roadmap and review-gate panel, see [herdr-project-map](https://github.com/Bjorn-Pettersson/herdr-project-map).

## Install

Copy the folders you want into `~/.config/herdr-app/mods/`. Herdr never overwrites an existing mod, so rename on a clash.

1. They read files that Claude Code's statusline command writes. Needs `jq` and `python3`.
2. Add to `~/.claude/settings.json`, with the path where you copied the mod:
   ```json
   "statusLine": { "type": "command", "command": "~/.config/herdr-app/mods/claude-usage/statusline-usage.sh" }
   ```
   If you already have a statusline command, add the first block of `statusline-usage.sh` (the part that writes `~/.claude/state/herdr-usage/<terminal>.json`) to it.
3. `claude-usage` opens from the command palette ("Claude usage"). For `claude-quick`, add a block to a layout:
   ```json
   { "id": "claude-limits", "type": "block", "content": { "mod": "claude-quick" }, "size": { "px": 150 } }
   ```
4. Limits appear after the first Claude reply in a terminal that Herdr started.

The daily chart reads `~/.claude/state/herdr-usage-log.csv`, which the statusline script appends to every 10 minutes. Set `USAGE_LOG` to move it.

## What the mods touch

- Both read `~/.claude/state/` and run `python3 ctx.py` on your transcripts. No network.

## Licence

MIT.
