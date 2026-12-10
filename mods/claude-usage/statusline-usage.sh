#!/usr/bin/env bash
# Claude Code statusline command for the claude-usage and claude-quick Herdr mods.
# Reads the statusline JSON on stdin, keeps the latest copy per Herdr terminal, logs the
# weekly limit every 10 minutes (for the daily chart) and prints a one-line statusline.
# Needs jq. Install: set "statusLine": {"type": "command", "command": "<path to this file>"}
# in ~/.claude/settings.json.
input=$(cat)

# Herdr sets HC_TERMINAL_ID in every terminal it starts.
if [ -n "$HC_TERMINAL_ID" ]; then
  dir="$HOME/.claude/state/herdr-usage"; mkdir -p "$dir"
  jq -c --arg t "$HC_TERMINAL_ID" --argjson now "$(date +%s)" '. + {herdr_terminal: $t, written_at: $now}' \
    <<<"$input" > "$dir/.$HC_TERMINAL_ID.tmp" 2>/dev/null && mv "$dir/.$HC_TERMINAL_ID.tmp" "$dir/$HC_TERMINAL_ID.json"
fi
LOG="${USAGE_LOG:-$HOME/.claude/state/herdr-usage-log.csv}"

s=$(jq -r '.rate_limits.five_hour.used_percentage // empty' <<<"$input")
sr=$(jq -r '.rate_limits.five_hour.resets_at // empty' <<<"$input")
w=$(jq -r '.rate_limits.seven_day.used_percentage // empty' <<<"$input")
wr=$(jq -r '.rate_limits.seven_day.resets_at // empty' <<<"$input")
ctx=$(jq -r '.context_window.used_percentage // 0' <<<"$input")
model=$(jq -r '.model.display_name // ""' <<<"$input")

fmt() { [ -n "$1" ] && { date -d "@$1" +"%a %H:%M" 2>/dev/null || date -r "$1" +"%a %H:%M" 2>/dev/null; }; }

if [ -n "$s" ]; then
  printf "%s | 5h %.0f%% (resets %s) | week %.0f%% (resets %s) | ctx %.0f%%" \
    "$model" "$s" "$(fmt "$sr")" "${w:-0}" "$(fmt "$wr")" "$ctx"
  now=$(date +%s); last=$(tail -n1 "$LOG" 2>/dev/null | cut -d, -f1)
  if [ -z "$last" ] || [ $((now - ${last:-0})) -ge 600 ] 2>/dev/null; then
    mkdir -p "$(dirname "$LOG")"
    [ -f "$LOG" ] || echo "epoch,session_pct,session_reset,weekly_pct,weekly_reset" > "$LOG"
    echo "$now,$s,$sr,$w,$wr" >> "$LOG"
  fi
else
  printf "%s | ctx %.0f%%" "$model" "$ctx"
fi
