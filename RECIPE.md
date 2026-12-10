# Claude usage

Two mods that show how much of your Claude plan you have used and what fills each agent's context window. `claude-usage` is a popup opened from the command palette. `claude-quick` is a small sidebar panel with the two limit bars; clicking it opens the popup. Install both: the panel reads the files the popup's statusline script writes.

![Claude usage](preview.png)

## claude-usage, the popup

### What you see

A 340 by 600 popup on the chrome background, scrolling, 14px padding, 12.5px text.
1. Title "Claude usage".
2. ACCOUNT LIMITS. Two rows, "5-hour session" and "Week". Each has the percentage on the right, a 7px bar and a line below it. The bar is blue under 50%, amber from 50%, red from 80%. A white 2px tick on the bar marks the pace, the share of the window already elapsed. The line reads "resets in 2h 10m (17:00)" on the left and "ahead of pace", "on pace" or "under pace" (5 points either way) on the right. After a reset with no new report it reads "reset since last report".
3. A seven bar chart "Weekly % used per day", one bar per day of the current weekly window, today in blue, past days grey, future days dark. The number of points used that day sits above each bar.
4. AGENTS with a count. One row per Claude Code agent: status dot, "space · tab", and a fold arrow. Under it the model name and "62k / 200k · 31%", then a stacked bar of what the context holds. The focused agent starts open. Open rows list nine categories (system prompt, built-in tools, MCP tools, CLAUDE.md memory, skills list, your messages, Claude's replies, tool calls, tool results), each with a colour square and token count, then "Free". "Go to agent" focuses it.

### How it behaves

- Updates when `~/.claude/state/herdr-usage/` changes, and every 60 seconds for the countdowns.
- An agent with no report yet reads "No report yet. Send it a message."
- Without any report the limits section says "No limits reported yet."
- The category split is an estimate. The total is exact.

### Built from

- Mod `claude-usage`, `"place": "none"`, palette entry "Claude usage" that runs `mod.open`, overlay 340 by 600.
- `statusline-usage.sh`, a Claude Code statusline command. It writes the statusline JSON plus `herdr_terminal` (from `HC_TERMINAL_ID`) and `written_at` to `~/.claude/state/herdr-usage/<terminal>.json`, appends `epoch,session_pct,session_reset,weekly_pct,weekly_reset` to `~/.claude/state/herdr-usage-log.csv` at most every 10 minutes, and prints a one line statusline.
- `ctx.py <transcript.jsonl>` prints `{total, categories: [{key, tokens}], turns}`. The total is the latest main thread reply's input, cache and output tokens. The split is each part's character count, scaled to the total. Run with `python3 -I`.
- Herdr API: `agents()` (filtered to `app === "claude-code"` with no `/` in the address), `watchFolder`, `readTextFile`, `exec`, `run("agent.focus")`, `theme()`.

### Watch out

- Limits only exist for Claude subscriptions. With an API key the statusline has no `rate_limits` and the limits section stays empty.
- The statusline JSON must have `transcript_path` for the context split.
- Only agents started by Herdr have `HC_TERMINAL_ID`.
- `ctx.py` can take a few seconds on long transcripts, so it runs once per report.

### Done when

- `herdr-app check claude-usage` passes.
- With the statusline command installed and one reply sent, the popup shows both limits with pace ticks.
- The agent row's categories add up to the used tokens, and "Free" is size minus used.
- Deleting `herdr-usage/` and reopening shows the two empty states.

## claude-quick, the sidebar panel

### What you see

A block with the chrome background and a 1px top border.
- Header, 41px: "Claude limits" in dim 11.5px, and a minus button on the right. Minimised, the header shows "5h 12% · week 30%" and the button becomes a plus.
- Body: a card with two meters, "5h" and "Week". Each has a label, the percentage, "· 2h 10m" until reset, a 5px usage bar (blue, amber from 50%, red from 80%) and under it a 3px green bar for the share of the window elapsed.
- Under the meters, in 10.5px dim text, "This agent's context: 31% of 200k" for the focused terminal.
- Narrower than 160px it shows only the percentages in a column.

### How it behaves

- Hover highlights the card. Click opens `claude-usage` with `mod.open`.
- Without a report the card says "Limits show after a Claude reply".
- The minus button resizes the block to 41px and plus restores the height it had (stored in `localStorage`, default 140). It finds its own block in the layout by mod name, so any block id works. It hides the button when the block has no `px` size.
- Reloads when `~/.claude/state/herdr-usage/` changes and every 60 seconds.

### Built from

- Mod `claude-quick`, `"place": "none"`. Place it as a block, for example `{ "id": "claude-limits", "type": "block", "content": { "mod": "claude-quick" }, "size": { "px": 150 } }`.
- Reads the files `claude-usage/statusline-usage.sh` writes. Install `claude-usage` too, or any statusline command that writes the same JSON.
- Icons `minus.svg` and `plus.svg` come from Herdr's `mods/workspace-chrome`.
- Herdr API: `layout()`, `focused()`, `watchFolder`, `readTextFile`, `exec`, `run("layout.resize")`, `run("mod.open")`.

### Watch out

- The block needs a pixel height for minimise to work. With a weight size the button is hidden.
- Limits are account wide. Idle sessions keep rewriting old limits, so take the latest reset time for each window and, at the same reset, the highest percentage.

### Done when

- `herdr-app check claude-quick` passes.
- With the statusline installed, both meters show the same percentages as the popup.
- Minimise then plus returns to the earlier height.
- Clicking the card opens the popup.
