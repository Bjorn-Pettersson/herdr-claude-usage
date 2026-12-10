# Claude quick

A small sidebar panel that keeps your Claude limits in view. Click it to open the full `claude-usage` popup.

![Claude quick](preview.png)

## What you see

A block with the chrome background and a 1px top border.
- Header, 41px: "Claude limits" in dim 11.5px, and a minus button on the right. Minimised, the header shows "5h 12% · week 30%" and the button becomes a plus.
- Body: a card with two meters, "5h" and "Week". Each has a label, the percentage, "· 2h 10m" until reset, a 5px usage bar (blue, amber from 50%, red from 80%) and under it a 3px green bar for the share of the window elapsed.
- Under the meters, in 10.5px dim text, "This agent's context: 31% of 200k" for the focused terminal.
- Narrower than 160px it shows only the percentages in a column.

## How it behaves

- Hover highlights the card. Click opens `claude-usage` with `mod.open`.
- Without a report the card says "Limits show after a Claude reply".
- The minus button resizes the block to 41px and plus restores the height it had (stored in `localStorage`, default 140). It finds its own block in the layout by mod name, so any block id works. It hides the button when the block has no `px` size.
- Reloads when `~/.claude/state/herdr-usage/` changes and every 60 seconds.

## Built from

- Mod `claude-quick`, `"place": "none"`. Place it as a block, for example `{ "id": "claude-limits", "type": "block", "content": { "mod": "claude-quick" }, "size": { "px": 150 } }`.
- Reads the files `claude-usage/statusline-usage.sh` writes. Install `claude-usage` too, or any statusline command that writes the same JSON.
- Icons `minus.svg` and `plus.svg` come from Herdr's `mods/workspace-chrome`.
- Herdr API: `layout()`, `focused()`, `watchFolder`, `readTextFile`, `exec`, `run("layout.resize")`, `run("mod.open")`.

## Watch out

- The block needs a pixel height for minimise to work. With a weight size the button is hidden.
- Limits are account wide, so the newest report from any terminal wins.

## Done when

- `herdr-app check claude-quick` passes.
- With the statusline installed, both meters show the same percentages as the popup.
- Minimise then plus returns to the earlier height.
- Clicking the card opens the popup.
