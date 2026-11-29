// ダッシュボード本体: ウィジェットの読み込み・並べ方・ナビ・設定を担当する。
// 機能の追加は js/widgets/ にファイルを足して、js/widgets/index.js に1行登録するだけ(README 参照)。
import widgets from "./widgets/index.js";
import { createBus } from "./core/bus.js";
import { loadState, saveState, clearState } from "./core/store.js";
import { buildSettings } from "./core/settings.js";

const $ = id => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const bus = createBus();
const state = loadState(widgets);
const save = () => saveState(state);

const main = $("main");
const panes = new Map();                 // id -> { w, el, body, actions, badge, divider, nav, inst }
const loadedStyles = new Set();
const statuses = {}, counts = {};        // ウィジェットが ctx.setStatus / ctx.setCount で報告する状態

function useStyles(w) {
  for (const href of w.styles || []) {
    if (loadedStyles.has(href)) continue;
    loadedStyles.add(href);
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href;
    document.head.append(l);
  }
}

/* ---------- バッジ・全体ステータス ---------- */
function paintBadge(el, level, text) {
  el.hidden = !text;
  el.className = `badge ${level}`;
  const dot = mk("span", "dot" + (level === "ok" ? "" : " " + level));
  el.replaceChildren(dot, document.createTextNode(text || ""));
}

function updateTop() {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const levels = Object.values(statuses).map(s => s.level);
  let level = "ok", text = "すべて正常";
  if (total > 0) { level = "crit"; text = `警報・予報 ${total}件`; }
  else if (levels.includes("crit")) { level = "crit"; text = "接続に問題あり"; }
  else if (levels.includes("warn")) { level = "warn"; text = "一部で注意"; }
  paintBadge($("sysBadge"), level, text);
  $("topSub").textContent = state.order.filter(id => !state.hidden.includes(id)).map(id => panes.get(id).w.title).join(" · ");
}

/* ---------- ウィジェットの起動(1つが壊れても他は動く) ---------- */
function mountWidget(id) {
  const p = panes.get(id), w = p.w;
  p.inst?.destroy?.();
  p.body.replaceChildren(); p.actions.replaceChildren();
  p.body.className = `pane-body w-${w.id}`;
  delete statuses[id]; delete counts[id];
  paintBadge(p.badge, "ok", ""); p.nav.count.hidden = true;
  useStyles(w);
  const ctx = {
    id,
    bus,
    actions: p.actions,                                   // パネル見出しの操作エリア(ボタン・プルダウンを置ける)
    get config() { return state.config[id]; },
    setConfig(patch) { Object.assign(state.config[id], patch); save(); },
    setStatus(level, text) { statuses[id] = { level, text }; paintBadge(p.badge, level, text); updateTop(); },   // level: ok | info | warn | crit
    setCount(n) { counts[id] = n; p.nav.count.textContent = n; p.nav.count.hidden = !n; updateTop(); },          // 警報などの件数(サイドバーに表示)
  };
  try {
    p.inst = w.mount(p.body, ctx) || {};
  } catch (e) {
    console.error(`[widget:${id}] mount failed`, e);
    p.inst = {};
    p.body.replaceChildren(mk("div", "widget-error", `「${w.title}」を読み込めませんでした: ${e.message}`));
    ctx.setStatus("crit", "エラー");
  }
}

/* ---------- 並べ方 ---------- */
// DOMは動かさず CSS の order だけで並べ替える(YouTube の iframe が再読込されないように)
function layout() {
  main.classList.toggle("col", state.orient === "col");
  $("btnRow").setAttribute("aria-pressed", String(state.orient !== "col"));
  $("btnCol").setAttribute("aria-pressed", String(state.orient === "col"));
  const visible = state.order.filter(id => !state.hidden.includes(id));
  state.order.forEach(id => {
    const p = panes.get(id);
    const i = visible.indexOf(id);
    const shown = i >= 0;
    p.el.style.display = shown ? "" : "none";
    p.el.style.order = String(i * 2 + 1);
    p.el.style.flex = `${state.sizes[id]} 1 0`;
    p.divider.style.display = shown && i > 0 ? "" : "none";
    p.divider.style.order = String(i * 2);
    p.nav.btn.setAttribute("aria-pressed", String(shown));
  });
  updateTop();
}

function attachDrag(divider, id) {
  divider.addEventListener("pointerdown", e => {
    const visible = state.order.filter(x => !state.hidden.includes(x));
    const prevId = visible[visible.indexOf(id) - 1];
    if (!prevId) return;
    const a = panes.get(prevId).el, b = panes.get(id).el;
    const col = getComputedStyle(main).flexDirection === "column";
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const start = col ? ra.top : ra.left;
    const len = col ? ra.height + rb.height : ra.width + rb.width;
    const total = state.sizes[prevId] + state.sizes[id];
    divider.setPointerCapture(e.pointerId);
    divider.classList.add("drag"); document.body.classList.add("dragging");
    const move = ev => {
      const p = Math.min(0.9, Math.max(0.1, ((col ? ev.clientY : ev.clientX) - start) / len));
      state.sizes[prevId] = Math.round(p * total * 10) / 10;
      state.sizes[id] = Math.round((1 - p) * total * 10) / 10;
      layout();
    };
    const up = () => {
      divider.classList.remove("drag"); document.body.classList.remove("dragging");
      divider.removeEventListener("pointermove", move); divider.removeEventListener("pointerup", up);
      save();
    };
    divider.addEventListener("pointermove", move); divider.addEventListener("pointerup", up);
  });
}

/* ---------- 組み立て ---------- */
const byId = Object.fromEntries(widgets.map(w => [w.id, w]));
const ICON_FALLBACK = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/></svg>';
const iconOf = w => (w.icon && w.icon.trim().startsWith("<svg")) ? w.icon : ICON_FALLBACK;     // widgets は自前のコードなので innerHTML で良い

for (const id of state.order) {
  const w = byId[id];
  const divider = mk("div", "divider");
  const el = mk("section", "pane"); el.dataset.id = id;
  const head = mk("header", "pane-h");
  const h2 = mk("h2"); h2.innerHTML = iconOf(w); h2.append(document.createTextNode(w.title));
  const actions = mk("div", "pane-actions");
  const badge = mk("span", "badge ok"); badge.hidden = true;
  head.append(h2, actions, badge);
  const body = mk("div", "pane-body");
  el.append(head, body);
  main.append(divider, el);

  // サイドバーの表示/非表示ボタン
  const btn = mk("button", "nav-item"); btn.type = "button"; btn.title = `${w.title}の表示/非表示`;
  btn.innerHTML = iconOf(w).replace(/width="\d+" height="\d+"/, 'width="16" height="16"');
  btn.append(document.createTextNode(w.title));
  const count = mk("span", "count"); count.hidden = true; btn.append(count);
  btn.onclick = () => {
    const hide = !state.hidden.includes(id);
    state.hidden = hide ? [...state.hidden, id] : state.hidden.filter(x => x !== id);
    panes.get(id).inst?.onVisibility?.(!hide);
    layout(); save();
  };
  $("navWidgets").append(btn);

  panes.set(id, { w, el, body, actions, badge, divider, nav: { btn, count }, inst: null });
  attachDrag(divider, id);
}

$("btnRow").onclick = () => { state.orient = "row"; layout(); save(); };
$("btnCol").onclick = () => { state.orient = "col"; layout(); save(); };
$("btnReverse").onclick = () => { state.order.reverse(); layout(); save(); };
$("btnReload").onclick = () => { for (const p of panes.values()) p.inst?.refresh?.(); };

$("btnSettings").onclick = () => {
  const box = $("settings");
  if (!box.classList.contains("open")) {
    buildSettings(box, widgets, state, {
      onClose: () => box.classList.remove("open"),
      onSave(patches) {
        for (const [id, patch] of Object.entries(patches)) {
          Object.assign(state.config[id], patch);
          const inst = panes.get(id).inst;
          if (inst?.onConfig) inst.onConfig(); else mountWidget(id);
        }
        save(); box.classList.remove("open");
      },
      onReset() { clearState(); location.reload(); },
    });
  }
  box.classList.toggle("open");
};
document.addEventListener("keydown", e => { if (e.key === "Escape") $("settings").classList.remove("open"); });

// 時計(JST)
const pad = n => String(n).padStart(2, "0");
const tick = () => {
  const t = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", dateStyle: "short", timeStyle: "medium" }).format(new Date()).replace(" ", "T"));
  $("clock").textContent = `${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())} JST`;
};
tick(); setInterval(tick, 1000);

layout();
for (const id of state.order) {
  mountWidget(id);
  if (state.hidden.includes(id)) panes.get(id).inst?.onVisibility?.(false);
}
updateTop();
