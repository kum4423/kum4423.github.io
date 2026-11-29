// ダッシュボード本体: ウィジェットの読み込み・並べ方・設定を担当する。
// 機能の追加は js/widgets/ にファイルを足して、js/widgets/index.js に1行登録するだけ(README 参照)。
import widgets from "./widgets/index.js";
import { createBus } from "./core/bus.js";
import { loadState, saveState, clearState } from "./core/store.js";
import { buildSettings } from "./core/settings.js";

const $ = id => document.getElementById(id);
const bus = createBus();
const state = loadState(widgets);
const save = () => saveState(state);

const main = $("main");
const panes = new Map();                 // id -> { w, el, body, divider, inst }
const loadedStyles = new Set();

function useStyles(w) {
  for (const href of w.styles || []) {
    if (loadedStyles.has(href)) continue;
    loadedStyles.add(href);
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href;
    document.head.append(l);
  }
}

/* ---------- ウィジェットの起動(1つが壊れても他は動く) ---------- */
function mountWidget(id) {
  const p = panes.get(id), w = p.w;
  p.inst?.destroy?.();
  p.body.replaceChildren();
  p.body.className = `pane-body w-${w.id}`;
  useStyles(w);
  const ctx = {
    id,
    bus,
    get config() { return state.config[id]; },
    setConfig(patch) { Object.assign(state.config[id], patch); save(); },
  };
  try {
    p.inst = w.mount(p.body, ctx) || {};
  } catch (e) {
    console.error(`[widget:${id}] mount failed`, e);
    p.inst = {};
    const err = document.createElement("div");
    err.className = "widget-error";
    err.textContent = `「${w.title}」を読み込めませんでした: ${e.message}`;
    p.body.replaceChildren(err);
  }
}

/* ---------- 並べ方 ---------- */
// DOMは動かさず CSS の order だけで並べ替える(YouTube の iframe が再読込されないように)
function layout() {
  main.classList.toggle("col", state.orient === "col");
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
  });
  document.querySelectorAll("#toggles button").forEach(b => b.classList.toggle("on", !state.hidden.includes(b.dataset.id)));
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
for (const id of state.order) {
  const w = byId[id];
  const divider = Object.assign(document.createElement("div"), { className: "divider" });
  const el = Object.assign(document.createElement("section"), { className: "pane" });
  el.dataset.id = id;
  const body = Object.assign(document.createElement("div"), { className: "pane-body" });
  el.append(body);
  main.append(divider, el);
  panes.set(id, { w, el, body, divider, inst: null });
  attachDrag(divider, id);
}

// バーの表示/非表示ボタン
for (const w of widgets) {
  const b = Object.assign(document.createElement("button"), { textContent: `${w.icon || ""} ${w.title}`.trim(), title: `${w.title}の表示/非表示` });
  b.dataset.id = w.id;
  b.onclick = () => {
    const hide = !state.hidden.includes(w.id);
    state.hidden = hide ? [...state.hidden, w.id] : state.hidden.filter(x => x !== w.id);
    panes.get(w.id).inst?.onVisibility?.(!hide);
    layout(); save();
  };
  $("toggles").append(b);
}

$("btnOrient").onclick = () => { state.orient = state.orient === "row" ? "col" : "row"; layout(); save(); };
$("btnReverse").onclick = () => { state.order.reverse(); layout(); save(); };
$("btnReload").onclick = () => { for (const p of panes.values()) p.inst?.refresh?.(); };

$("btnSettings").onclick = () => {
  const box = $("settings");
  if (!box.classList.contains("open")) {
    buildSettings(box, widgets, state, {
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

layout();
for (const id of state.order) {
  mountWidget(id);
  if (state.hidden.includes(id)) panes.get(id).inst?.onVisibility?.(false);
}
