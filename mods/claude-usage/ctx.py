#!/usr/bin/env python3
"""Estimate what a Claude Code session's context window holds, from its transcript.

Usage: ctx.py <transcript.jsonl>
Prints JSON: {"total": tokens, "categories": [{"key", "tokens"}...], "turns": n}

"total" is exact: the input + cache tokens of the latest main-thread reply,
plus its output. The split across categories is an estimate: each part's
size in characters, scaled so the parts add up to the exact total.
"""
import json
import sys

# Attachments that are re-sent whole: keep only the latest copy of each.
LATEST_ONLY = {
    "skill_listing", "instructions", "environment", "model", "session_context",
    "credential_org", "date", "auto_mode", "nested_memory",
}
SKIP = {"prompt_snapshot"}
IMAGE_CHARS = 6400  # an image costs roughly 1.6k tokens, whatever its base64 size


def attachment_key(kind):
    if kind == "skill_listing":
        return "skills"
    if kind.startswith("mcp"):
        return "mcp"
    if "memory" in kind or kind in ("instructions", "claude_md"):
        return "memory"
    if kind in ("deferred_tools_delta", "agent_listing_delta"):
        return "tools"
    if kind == "queued_command":
        return "user"
    return "system"


def size(value):
    if isinstance(value, str):
        return len(value)
    if isinstance(value, list):
        return sum(size(v) for v in value)
    if isinstance(value, dict):
        if value.get("type") == "image":
            return IMAGE_CHARS
        if value.get("type") == "text":
            return len(value.get("text", ""))
        return len(json.dumps(value, ensure_ascii=False))
    return 0


def main(path):
    shape = None
    latest = {}          # attachment type -> (key, chars), re-sent ones
    chars = {}           # key -> chars, reset at a compaction
    usage = None
    turns = 0

    def add(key, n):
        chars[key] = chars.get(key, 0) + n

    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if r.get("isSidechain"):
                continue
            t = r.get("type")
            if t == "api-request-shape":
                s = r.get("shape")
                if isinstance(s, str):
                    try:
                        s = json.loads(s)
                    except ValueError:
                        s = None
                if isinstance(s, dict):
                    shape = s
            elif t == "system" and r.get("subtype") == "compact_boundary":
                chars = {}
            elif t == "attachment":
                a = r.get("attachment") or {}
                kind = a.get("type", "")
                if kind in SKIP:
                    continue
                n = len(json.dumps(a, ensure_ascii=False))
                if kind in LATEST_ONLY:
                    latest[kind] = (attachment_key(kind), n)
                else:
                    add(attachment_key(kind), n)
            elif t in ("user", "assistant"):
                content = (r.get("message") or {}).get("content")
                if isinstance(content, str):
                    add("user" if t == "user" else "reply", len(content))
                    if t == "user":
                        turns += 1
                    continue
                for b in content or []:
                    bt = b.get("type")
                    if bt == "text":
                        add("user" if t == "user" else "reply", len(b.get("text", "")))
                    elif bt == "tool_use":
                        add("calls", len(json.dumps(b.get("input", {}), ensure_ascii=False)) + len(b.get("name", "")))
                    elif bt == "tool_result":
                        add("results", size(b.get("content")))
                    elif bt == "image":
                        add("user", IMAGE_CHARS)
                    # thinking blocks: earlier turns' thinking is dropped from context
                if t == "assistant":
                    u = (r.get("message") or {}).get("usage")
                    if u:
                        usage = u

    for key, n in latest.values():
        add(key, n)
    if shape:
        add("system", size(shape.get("system") or []))
        for tool in shape.get("tools") or []:
            n = len(json.dumps(tool, ensure_ascii=False))
            add("mcp" if str(tool.get("name", "")).startswith("mcp__") else "tools", n)

    total = 0
    if usage:
        total = sum(int(usage.get(k) or 0) for k in (
            "input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"))
    est = sum(chars.values()) or 1
    scale = total / est if total else 0.25
    order = ["system", "tools", "mcp", "memory", "skills", "user", "reply", "calls", "results"]
    cats = [{"key": k, "tokens": round(chars.get(k, 0) * scale)} for k in order if chars.get(k)]
    print(json.dumps({"total": total, "categories": cats, "turns": turns}))


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except (OSError, IndexError) as e:
        print(json.dumps({"error": str(e)}))
