// Sidebar panel: Claude's 5h and weekly limits at a glance. Click opens the claude-usage popup.
// Limits come from ~/.claude/state/herdr-usage/*.json, written by claude-usage/statusline-usage.sh.
// It can minimise to its header: it finds its own block in the layout, so any block id works.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, run, exec, readTextFile, watchFolder, home, focused, layout, checking } from "herdr";

const ICONS = "mods/workspace-chrome";   // minus.svg and plus.svg ship with Herdr
const HEADER = 41;                       // minimised: just the header
const MOD = "claude-quick";

function findBlock(node) {
  if (node?.type === "block" && node.content?.mod === MOD) return node;
  for (const child of node?.children ?? []) {
    const found = findBlock(child);
    if (found) return found;
  }
  return null;
}
const now = () => Math.floor(Date.now() / 1000);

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

function until(ts) {
  const s = ts - now();
  if (s <= 0) return "reset";
  const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d > 0 ? `${d}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
}

export default class ClaudeQuick extends View {
  init(_props, cx) {
    this.dir = `${home()}/.claude/state/herdr-usage`;
    this.limits = null;  // {five_hour, seven_day}: account limits, freshest reading of each
    this.byTerm = {};    // terminal -> report (context per agent)
    this.width = 268;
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
      const r = await exec("sh", ["-c", 'ls -1 "$1"/*.json 2>/dev/null', "_", this.dir]).catch(() => null);
      const files = (r?.stdout ?? "").split("\n").filter(Boolean);
      const byTerm = {};
      for (const f of files) {
        const text = await readTextFile(f).catch(() => null);
        try {
          const s = JSON.parse(text ?? "");
          byTerm[s.herdr_terminal] = s;
        } catch { /* half-written file */ }
      }
      this.byTerm = byTerm;
      this.limits = limitsOf(Object.values(byTerm));
      cx.notify();
    });
  }

  meter(t, label, lim, narrow, span) {
    const over = !lim?.resets_at || lim.resets_at <= now();
    // Share of the window already elapsed, shown in green under the usage bar.
    const elapsed = over ? 0 : Math.max(0, Math.min(100, (1 - (lim.resets_at - now()) / span) * 100));
    const timeBar = div().relative().h(3).flex_1().rounded(2).bg(t.raised)
      .child(div().h_full().w(`${elapsed}%`).rounded(2).bg(t.ansi2));
    const pct = over ? 0 : Math.round(lim.used_percentage ?? 0);
    const color = pct >= 80 ? t.blocked : pct >= 50 ? t.working : t.accent;
    const bar = div().relative().h(5).flex_1().rounded(3).bg(t.raised)
      .child(div().h_full().w(`${Math.max(0, Math.min(100, pct))}%`).rounded(3).bg(color));
    if (narrow) return v_flex().gap(2).items_center().child(div().text_size(10).text_color(t.muted).child(`${pct}%`));
    return v_flex().gap(4)
      .child(h_flex().justify_between().items_center().text_size(11.5)
        .child(div().text_color(t.muted).child(label))
        .child(h_flex().gap(6).items_center()
          .child(div().text_color(t.foreground).font_medium().child(`${pct}%`))
          .when(Boolean(lim), (el) => el.child(div().text_size(10.5).text_color(t.dim).child(over ? "reset" : `· ${until(lim.resets_at)}`)))))
      .child(v_flex().gap(2).child(h_flex().child(bar)).child(h_flex().child(timeBar)));
  }

  // Minimise to the header, or open back to the height it had.
  toggle(id, min, height) {
    if (min) {
      run("layout.resize", { id, px: Number(localStorage.getItem("height")) || 140 });
    } else {
      if (height) localStorage.setItem("height", String(height));
      run("layout.resize", { id, px: HEADER });
    }
  }

  render() {
    const t = theme();
    const narrow = this.width < 160;
    const lim = this.limits;
    const term = focused()?.terminal;
    const ctx = term && this.byTerm[term]?.context_window;
    const block = findBlock(layout());
    const height = block?.size?.px;
    const min = height != null && height <= HEADER + 6;
    const pct = (l) => (!l?.resets_at || l.resets_at <= now() ? 0 : Math.round(l.used_percentage ?? 0));

    return v_flex().id("root").size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13)
      .on_size_change((size, cx) => { this.width = size.width; cx.notify(); })
      .when(!narrow, (el) => el.child(h_flex().px(16).h(HEADER).pt(14).pb(5).flex_none().items_center().gap(8)
        .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Claude limits"))
        .child(div().flex_1())
        .when(min && Boolean(lim), (el) => el.child(div().text_size(10.5).text_color(t.dim)
          .child(`5h ${pct(lim.five_hour)}% · week ${pct(lim.seven_day)}%`)))
        .when(Boolean(block?.size?.px), (el) => el.child(div().id("q-toggle").text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground))
          .tooltip(min ? "Open" : "Minimise")
          .on_click(() => this.toggle(block.id, min, height))
          .child(svg(`${ICONS}/${min ? "plus" : "minus"}.svg`).size(14))))))
      .when(!min || narrow, (el) => el.child(v_flex().id("quick-list").flex_1().min_h(0).px(8).pb(8).gap(2).overflow_y_scrollbar()
        .child(v_flex().id("limits").px(narrow ? 4 : 8).py(7).gap(6).rounded(7)
          .cursor_pointer().hover((s) => s.bg(t.hover))
          .on_click(() => run("mod.open", { name: "claude-usage" }))
          .tooltip("Claude usage")
          .when(!lim, (el) => el.child(div().text_size(11).text_color(t.dim).child(narrow ? "–" : "Limits show after a Claude reply")))
          .when(Boolean(lim), (el) => el
            .child(this.meter(t, "5h", lim.five_hour, narrow, 5 * 3600))
            .child(this.meter(t, "Week", lim.seven_day, narrow, 7 * 86400))
            .when(Boolean(ctx) && !narrow, (el) => el.child(div().text_size(10.5).text_color(t.dim)
              .child(`This agent's context: ${Math.round(ctx.used_percentage ?? 0)}% of ${(ctx.context_window_size ?? 0) >= 1e6 ? `${(ctx.context_window_size / 1e6).toFixed(0)}M` : `${Math.round((ctx.context_window_size ?? 0) / 1000)}k`}`)))))));
  }
}
