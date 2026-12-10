// Claude Code usage: the account's 5h and weekly limits, and what each agent's context holds.
// Data: ~/.claude/statusline-usage.sh writes the statusline JSON per herdr terminal to
// ~/.claude/state/herdr-usage/<terminal>.json; ctx.py splits the context from the transcript.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, theme, run, exec, readTextFile, watchFolder, home, appHome, checking } from "herdr";

const CATS = {
  system: ["System prompt", "ansi4"],
  tools: ["Built-in tools", "ansi6"],
  mcp: ["MCP tools", "ansi5"],
  memory: ["Memory (CLAUDE.md)", "ansi3"],
  skills: ["Skills list", "ansi13"],
  user: ["Your messages", "ansi2"],
  reply: ["Claude's replies", "ansi10"],
  calls: ["Tool calls", "ansi1"],
  results: ["Tool results", "ansi9"],
};
const WEEK = 7 * 86400;
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const now = () => Math.floor(Date.now() / 1000);
const clamp = (n) => Math.max(0, Math.min(100, n));
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);

function until(ts) {
  const s = ts - now();
  if (s <= 0) return "now";
  const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

function clock(ts) {
  const d = new Date(ts * 1000);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return ts - now() > 86400 ? `${DAYS[d.getDay()]} ${hm}` : hm;
}

// Idle sessions rewrite their reports with the limits they last saw, so the newest file can be
// stale. Usage only grows inside a window: take the latest window, then the highest reading.
function freshest(reports, key) {
  let best = null;
  for (const s of reports) {
    const l = s?.rate_limits?.[key];
    if (!l?.resets_at) continue;
    if (!best || l.resets_at > best.resets_at || (l.resets_at === best.resets_at && (l.used_percentage ?? 0) > (best.used_percentage ?? 0))) best = l;
  }
  return best;
}
function limitsOf(reports) {
  const five_hour = freshest(reports, "five_hour"), seven_day = freshest(reports, "seven_day");
  return five_hour || seven_day ? { five_hour, seven_day } : null;
}
const isClaude = (a) => a.app === "claude-code" && !a.address.includes("/");

export default class ClaudeUsage extends View {
  init(_props, cx) {
    this.dir = `${home()}/.claude/state/herdr-usage`;
    this.log = `${home()}/.claude/state/herdr-usage-log.csv`;
    this.status = {};   // terminal -> statusline JSON
    this.ctx = {};      // terminal -> { key, data } from ctx.py
    this.history = [];  // [{at, w, wr}]
    this.open = new Set();
    this.closed = new Set();
    if (checking()) return;
    this.reload(cx);
    cx.spawn(async (cx) => {
      for (;;) {
        await watchFolder(this.dir);
        this.reload(cx);
      }
    });
    // Countdowns, and a fallback if the watch is dropped.
    cx.timer.every(60000, (cx) => this.reload(cx));
  }

  reload(cx) {
    cx.spawn(async (cx) => {
      const list = agents().filter(isClaude);
      for (const a of list) {
        const text = await readTextFile(`${this.dir}/${a.address}.json`).catch(() => null);
        if (!text) continue;
        let s;
        try { s = JSON.parse(text); } catch { continue; }
        this.status[a.address] = s;
        const key = `${s.transcript_path}@${s.written_at}`;
        if (s.transcript_path && this.ctx[a.address]?.key !== key) {
          const script = `${appHome()}/mods/claude-usage/ctx.py`;
          const r = await exec("python3", ["-I", script, s.transcript_path], { timeout: 20000 }).catch(() => null);
          try { this.ctx[a.address] = { key, data: JSON.parse(r?.stdout ?? "") }; } catch { /* keep the last one */ }
        }
      }
      const csv = await readTextFile(this.log).catch(() => null);
      if (csv) {
        this.history = csv.trim().split("\n").slice(1).map((l) => {
          const [at, , , w, wr] = l.split(",").map(Number);
          return { at, w, wr };
        }).filter((r) => r.at && !Number.isNaN(r.w));
      }
      cx.notify();
    });
  }

  // The account's limits are shared by every session: take the freshest reading of each.
  limits() {
    return limitsOf(Object.values(this.status));
  }

  bar(t, pct, color, tick) {
    return div().relative().h(7).w_full().rounded(4).bg(t.raised)
      .child(div().h_full().w(`${clamp(pct)}%`).rounded(4).bg(color))
      .when(tick != null, (el) => el.child(div().absolute().top(-2).left(`${clamp(tick)}%`).w(2).h(11).bg(t.foreground)));
  }

  level(t, pct) {
    return pct >= 80 ? t.blocked : pct >= 50 ? t.working : t.accent;
  }

  limitRow(t, label, lim, span) {
    if (!lim) return null;
    const reset = lim.resets_at;
    const over = reset && reset <= now();
    const pct = over ? 0 : lim.used_percentage ?? 0;
    const pace = !over && reset ? ((now() - (reset - span)) / span) * 100 : null;
    return v_flex().gap(4)
      .child(h_flex().justify_between().items_center()
        .child(div().text_color(t.foreground).child(label))
        .child(div().text_color(t.foreground).font_semibold().child(`${Math.round(pct)}%`)))
      .child(this.bar(t, pct, this.level(t, pct), pace))
      .child(h_flex().justify_between().text_size(11).text_color(t.muted)
        .child(div().child(over ? "reset since last report" : `resets in ${until(reset)} (${clock(reset)})`))
        .when(pace != null, (el) => el.child(div().child(pct > pace + 5 ? "ahead of pace" : pct < pace - 5 ? "under pace" : "on pace"))));
  }

  // Weekly usage added per day in the current 7-day window, from the CSV log.
  dailyChart(t, weekReset) {
    if (!weekReset) return null;
    const start = weekReset - WEEK;
    const days = Array.from({ length: 7 }, (_, i) => ({ at: start + i * 86400, used: 0 }));
    // Count only rises above the highest reading so far: idle sessions log stale, lower numbers.
    let high = 0;
    for (const r of this.history) {
      if (r.wr !== weekReset || r.w <= high) continue;
      const i = Math.floor((r.at - start) / 86400);
      if (i >= 0 && i < 7) days[i].used += r.w - high;
      high = r.w;
    }
    const max = Math.max(5, ...days.map((d) => d.used));
    const today = Math.floor((now() - start) / 86400);
    return v_flex().gap(4)
      .child(div().text_size(11).text_color(t.muted).child("Weekly % used per day"))
      .child(h_flex().h(46).items_end().gap(4).children(days.map((d, i) =>
        v_flex().flex_1().items_center().justify_end().h_full().gap(2)
          .child(div().text_size(9.5).text_color(t.dim).child(d.used ? `${Math.round(d.used)}` : ""))
          .child(div().w_full().rounded(2).h(Math.max(2, (d.used / max) * 28))
            .bg(i === today ? t.accent : i < today ? t.muted : t.raised)))))
      .child(h_flex().gap(4).children(days.map((d, i) =>
        div().flex_1().text_center().text_size(10).text_color(i === today ? t.foreground : t.dim)
          .child(DAYS[new Date(d.at * 1000).getDay()]))));
  }

  agentRow(t, a) {
    const s = this.status[a.address];
    const cw = s?.context_window;
    const size = cw?.context_window_size ?? 200000;
    const c = this.ctx[a.address]?.data;
    const used = c?.total || (cw?.current_usage ? Object.values(cw.current_usage).reduce((x, y) => x + (y || 0), 0) : 0);
    const pct = cw?.used_percentage ?? (used / size) * 100;
    const open = this.open.has(a.address) || (a.focused && !this.closed.has(a.address));
    const head = h_flex().id(`h-${a.address}`).gap(8).items_center().cursor_pointer()
      .on_click((_e, cx) => {
        if (open) { this.open.delete(a.address); this.closed.add(a.address); }
        else { this.open.add(a.address); this.closed.delete(a.address); }
        cx.notify();
      })
      .child(div().size(7).rounded(4).flex_none().bg(t[a.status] ?? t.idle))
      .child(div().flex_1().truncate().text_color(t.foreground).child(`${a.space_name} · ${a.tab_name}`))
      .child(div().text_color(t.dim).text_size(11).child(open ? "▾" : "▸"));
    if (!s) {
      return v_flex().gap(3).child(head)
        .child(div().pl(15).text_size(11).text_color(t.dim).child("No report yet. Send it a message."));
    }
    const segs = (c?.categories ?? []).filter((x) => x.tokens > 0);
    return v_flex().gap(5)
      .child(head)
      .child(h_flex().pl(15).justify_between().text_size(11).text_color(t.muted)
        .child(div().child(s.model?.display_name ?? ""))
        .child(div().child(`${k(used)} / ${k(size)} · ${Math.round(pct)}%`)))
      .child(div().pl(15).child(
        segs.length
          ? h_flex().h(7).w_full().rounded(4).overflow_hidden().bg(t.raised).children(segs.map((x) =>
              div().h_full().w(`${(x.tokens / size) * 100}%`).bg(t[CATS[x.key]?.[1]] ?? t.muted)))
          : this.bar(t, pct, this.level(t, pct))))
      .when(open && segs.length > 0, (el) => el.child(v_flex().pl(15).pt(2).gap(3).text_size(11.5)
        .child(div().text_size(10.5).text_color(t.dim).child("What the used part holds"))
        .child(h_flex().h(12).w_full().mb(3).rounded(3).overflow_hidden().children(segs.map((x) =>
          div().h_full().w(`${(x.tokens / used) * 100}%`).bg(t[CATS[x.key]?.[1]] ?? t.muted))))
        .children(segs.map((x) => h_flex().gap(7).items_center()
          .child(div().size(8).rounded(2).flex_none().bg(t[CATS[x.key]?.[1]] ?? t.muted))
          .child(div().flex_1().text_color(t.foreground).child(CATS[x.key]?.[0] ?? x.key))
          .child(div().text_color(t.muted).child(`${k(x.tokens)}`))))
        .child(h_flex().gap(7).items_center()
          .child(div().size(8).rounded(2).flex_none().border(1).border_color(t.border))
          .child(div().flex_1().text_color(t.foreground).child("Free"))
          .child(div().text_color(t.muted).child(k(Math.max(0, size - used)))))
        .child(h_flex().pt(3).justify_between().text_size(10.5).text_color(t.dim)
          .child(div().child("Split is estimated from the transcript"))
          .child(div().id(`go-${a.address}`).text_color(t.accent).cursor_pointer()
            .on_click(() => run("agent.focus", { terminal: a.address }))
            .child("Go to agent →")))));
  }

  render() {
    const t = theme();
    const list = agents().filter(isClaude).sort((x, y) => (this.status[y.address] ? 1 : 0) - (this.status[x.address] ? 1 : 0));
    const lim = this.limits();
    const section = (title) => div().pt(6).text_size(10.5).font_semibold().text_color(t.dim).child(title.toUpperCase());
    return v_flex().id("root").size_full().overflow_y_scrollbar().bg(t.chrome).p(14).gap(12).text_size(12.5)
      .child(h_flex().justify_between().items_center()
        .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Claude usage")))
      .child(section("Account limits"))
      .child(lim
        ? v_flex().gap(14)
            .child(this.limitRow(t, "5-hour session", lim.five_hour, 5 * 3600))
            .child(this.limitRow(t, "Week", lim.seven_day, WEEK))
            .child(this.dailyChart(t, lim.seven_day?.resets_at))
        : div().text_color(t.dim).text_size(11.5).child("No limits reported yet. They appear after a Claude agent's next reply."))
      .child(section(`Agents · ${list.length}`))
      .children(list.length
        ? list.map((a) => this.agentRow(t, a))
        : [div().text_color(t.dim).text_size(11.5).child("No Claude Code agents running.")]);
  }
}
