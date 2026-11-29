// 状態の保存(localStorage)。レイアウトと、各ウィジェットの設定を1か所にまとめる。
const KEY = "dash.v2";
const OLD_KEY = "dash";   // 旧バージョン(映像+強震モニタ版)の保存キー

const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };

// 旧バージョンの設定を引き継ぐ
function migrateOld(old) {
  if (!old || typeof old !== "object") return null;
  const ratio = Number(old.ratio) > 0 ? Number(old.ratio) : 40;
  const lines = [];
  if (old.wn)   lines.push(`ウェザーニュース | ${old.wn}`);
  if (old.nerv) lines.push(`NERV | ${old.nerv}`);
  return {
    orient: old.layout === "col" ? "col" : "row",
    order: old.swap ? ["quake", "video"] : ["video", "quake"],
    sizes: { video: ratio, quake: 100 - ratio },
    config: { video: { ...(lines.length ? { sources: lines.join("\n") } : {}), current: old.src === "nerv" ? "NERV" : "ウェザーニュース" } },
  };
}

export function loadState(widgets) {
  const saved = read(KEY) ?? migrateOld(read(OLD_KEY)) ?? {};
  const ids = widgets.map(w => w.id);
  const savedOrder = Array.isArray(saved.order) ? saved.order : [];
  // 保存済みの並び順を尊重しつつ、新しく追加されたウィジェットは末尾に自動で加える
  const order = [...savedOrder.filter(id => ids.includes(id)), ...ids.filter(id => !savedOrder.includes(id))];
  const sizes = {}, config = {};
  for (const w of widgets) {
    sizes[w.id] = saved.sizes?.[w.id] > 0 ? saved.sizes[w.id] : (w.defaultSize ?? 50);
    const d = {};
    for (const s of w.settings || []) d[s.key] = s.default;
    config[w.id] = { ...d, ...(w.defaults || {}), ...(saved.config?.[w.id] || {}) };
  }
  return {
    orient: saved.orient === "col" ? "col" : "row",
    order,
    hidden: (Array.isArray(saved.hidden) ? saved.hidden : []).filter(id => ids.includes(id)),
    sizes,
    config,
  };
}

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}

export function clearState() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); } catch {}
}
