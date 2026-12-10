# Herdr Claude mods

Three mods for the Herdr desktop app that show what Claude Code is doing and where a project stands.

| Mod | What it is |
| --- | --- |
| `claude-usage` | Popup with the account's 5-hour and weekly limits, a pace marker, a daily chart, and what each Claude agent's context holds. |
| `claude-quick` | Slim sidebar panel with the two limit meters and the focused agent's context. Click opens `claude-usage`. |
| `project-map` | Panel for a GitHub repo: roadmap of milestones and issues, review gates with Approve and Request changes buttons, Mermaid diagrams, ADRs. |

Each folder has a `RECIPE.md`, the brief to rebuild the mod from scratch.

## Install

Copy the folders you want into `~/.config/herdr-app/mods/`. Herdr never overwrites an existing mod, so rename on a clash.

### claude-usage and claude-quick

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

### project-map

Needs `gh` logged in and `git`. Add it to a layout as a block, or open it with `pane.split {mod: "project-map"}`.
It follows the repo of the focused terminal. Props:

- `folder`: pin one repo.
- `reposDir`: folder whose git repos the picker lists. Default `~/code`.

The panel needs your Claude agent to follow the same conventions: stop at review gates, build `review/<issue>/`, and act on the verdict the panel types into its prompt. Install the agent files too:

1. Append `mods/project-map/agent/CLAUDE-snippet.md` to the `CLAUDE.md` of each repo (or to `~/.claude/CLAUDE.md`).
2. Copy `mods/project-map/agent/skills/review-artifacts/` to `~/.claude/skills/` (or `.claude/skills/` in the repo).

`claude-usage` and `claude-quick` need no agent files.

For the full process behind these conventions (one fresh Claude session per issue with `/codeclr`, and a loop that runs them), see [claude-codeclr](https://github.com/Bjorn-Pettersson/claude-codeclr).

## What the mods touch

- `claude-usage` and `claude-quick` read `~/.claude/state/` and run `python3 ctx.py` on your transcripts. No network.
- `project-map` runs `gh`, `git` and `python3 issue-usage.py` (reads your Claude transcripts for per-issue token counts). A verdict button adds labels and a comment to the issue and sends a line to an agent through `hc send`. It makes no network calls of its own, but `gh` does.

## Licence

MIT.
