// 地震情報ウィジェット(P2P地震情報 JSON API v2)。
// 他のウィジェット向けに bus で通知を出す: "quake:new"(地震情報) / "eew"(緊急地震速報) / "tsunami"(津波予報)
const API = "https://api.p2pquake.net/v2";
const WS_URL = "wss://api.p2pquake.net/v2/ws";
const POLL_MS = 60000;          // WebSocket が切れている間の再取得間隔

const SCALE = {
  "-1": ["?", "不明"], 0: ["0", "震度"], 10: ["1", "震度"], 20: ["2", "震度"], 30: ["3", "震度"], 40: ["4", "震度"],
  45: ["5弱", "震度"], 46: ["5弱~", "震度"], 50: ["5強", "震度"], 55: ["6弱", "震度"], 60: ["6強", "震度"], 70: ["7", "震度"],
};
const TSUNAMI = {
  None: "この地震による津波の心配なし", Unknown: "津波の有無は不明", Checking: "津波の有無を調査中",
  NonEffective: "若干の海面変動の可能性(被害の心配なし)", Watch: "津波注意報が発表中", Warning: "津波予報が発表中",
};
const GRADE = { MajorWarning: "大津波警報", Warning: "津波警報", Watch: "津波注意報" };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmtTime = t => (t || "").slice(5, 16);
const mag = h => (h && h.magnitude >= 0) ? `M${Number(h.magnitude).toFixed(1)}` : "M不明";
const dep = h => !h || h.depth < 0 ? "深さ不明" : h.depth === 0 ? "ごく浅い" : `深さ${h.depth}km`;

function scBadge(v, mini) {
  const [label, cap] = SCALE[v] || ["?", "不明"];
  const d = el("div", `sc s${v}`);
  const b = el("b", "", label);
  if (mini) { d.append(b); return d; }
  d.append(el("small", "", cap), b);
  return d;
}

export default {
  id: "quake",
  title: "地震情報",
  icon: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 8h2.5L5 3l2.5 10L9.3 6l1.2 2H15"/></svg>',
  defaultSize: 60,
  styles: ["css/widgets/quake.css"],
  settings: [{ key: "keep", type: "number", default: 40, min: 10, max: 100, label: "一覧に残す件数(10〜100)" }],

  mount(root, ctx) {
    root.innerHTML = `
      <div class="alerts"></div>
      <div class="qList"><div class="empty">読み込み中…</div></div>
      <div class="qDetail"><div class="empty">地震を選ぶと詳細が表示されます</div></div>`;
    const $ = s => root.querySelector(s);
    const keep = () => Math.min(100, Math.max(10, Number(ctx.config.keep) || 40));

    let quakes = [], tsunami = null, selectedId = null;
    const seen = new Set();
    let ws = null, retry = 0, pollTimer = null, eewTimer = null, reconnectTimer = null, closed = false;

    const LEVEL = { live: "ok", poll: "warn", err: "crit", "": "info" };
    const setStatus = (kind, text) => ctx.setStatus(LEVEL[kind] ?? "info", text);
    const link = Object.assign(document.createElement("a"), { className: "btn sm", href: "https://www.lmoni.bosai.go.jp/monitor/", target: "_blank", rel: "noopener", textContent: "強震モニタ ↗" });
    ctx.actions.append(link);
    const syncCount = () => ctx.setCount(root.querySelectorAll(".alert").length);

    /* ---- 描画 ---- */
    const renderList = () => {
      const box = $(".qList");
      box.replaceChildren();
      if (!quakes.length) { box.append(el("div", "empty", "地震情報はまだありません")); return; }
      for (const it of quakes) {
        const e = it.earthquake || {}, h = e.hypocenter || {};
        const row = el("div", "q" + (it.id === selectedId ? " sel" : "") + (it._new ? " new" : ""));
        row.append(scBadge(e.maxScale ?? -1));
        const m = el("div", "qm");
        m.append(el("div", "place", h.name || "震源不明"), el("div", "meta", `${fmtTime(e.time)} ・ ${mag(h)} ・ ${dep(h)}`));
        row.append(m);
        row.onclick = () => { selectedId = it.id; renderList(); renderDetail(); };
        box.append(row);
        it._new = false;
      }
    };

    const renderDetail = () => {
      const box = $(".qDetail");
      const it = quakes.find(x => x.id === selectedId) || quakes[0];
      box.replaceChildren();
      if (!it) { box.append(el("div", "empty", "地震を選ぶと詳細が表示されます")); return; }
      if (!selectedId) selectedId = it.id;
      const e = it.earthquake || {}, h = e.hypocenter || {};
      box.append(el("h3", "", h.name || "震源不明"));
      const kv = el("div", "kv");
      const lines = [`発生: ${e.time || "-"}`, `${mag(h)} ・ ${dep(h)}`, `津波: ${TSUNAMI[e.domesticTsunami] || e.domesticTsunami || "-"}`];
      if (it.issue?.source) lines.push(`発表: ${it.issue.source}`);
      if (it.comments?.freeFormComment) lines.push(it.comments.freeFormComment);
      lines.forEach((t, i) => { if (i) kv.append(document.createElement("br")); kv.append(document.createTextNode(t)); });
      box.append(kv);

      const groups = new Map();
      for (const p of it.points || []) {
        if (!groups.has(p.scale)) groups.set(p.scale, []);
        groups.get(p.scale).push(p.addr || p.pref || "");
      }
      [...groups.keys()].sort((a, b) => b - a).forEach(sc => {
        const g = el("div", "grp");
        g.append(scBadge(sc, true));
        const names = groups.get(sc);
        g.append(el("div", "names", names.slice(0, 40).join("、") + (names.length > 40 ? ` ほか${names.length - 40}地点` : "")));
        box.append(g);
      });
      if (!groups.size) box.append(el("div", "kv", "観測地点の情報はありません"));
    };
    const renderAll = () => { renderList(); renderDetail(); };

    const showEew = it => {
      if (it.test) return;
      const box = $(".alerts");
      box.querySelector(".eew")?.remove();
      if (it.cancelled) { syncCount(); return; }
      const h = it.earthquake?.hypocenter || {};
      const a = el("div", "alert eew", `緊急地震速報(警報) ${h.name || ""} ${mag(h)}`);
      const areas = (it.areas || []).map(x => x.name).filter(Boolean).slice(0, 12).join("、");
      if (areas) a.append(el("small", "", `対象: ${areas}`));
      box.prepend(a);
      clearTimeout(eewTimer);
      eewTimer = setTimeout(() => { a.remove(); syncCount(); }, 3 * 60 * 1000);
      syncCount();
    };
    const renderTsunami = () => {
      const box = $(".alerts");
      box.querySelector(".tsu")?.remove();
      if (!tsunami || tsunami.cancelled || !(tsunami.areas || []).length) { syncCount(); return; }
      const a = el("div", "alert tsu", "津波予報が発表されています");
      a.append(el("small", "", tsunami.areas.slice(0, 8).map(x => `${x.name}(${GRADE[x.grade] || "予報"})`).join("、")));
      box.append(a);
      syncCount();
    };

    /* ---- データ ---- */
    const addQuake = (it, isNew) => {
      if (!it || it.code !== 551 || seen.has(it.id)) return false;
      seen.add(it.id);
      if (isNew) it._new = true;
      quakes.push(it);
      quakes.sort((a, b) => (b.earthquake?.time || b.time || "").localeCompare(a.earthquake?.time || a.time || ""));
      quakes = quakes.slice(0, keep());
      return true;
    };
    const fetchHistory = async () => {
      const res = await fetch(`${API}/history?codes=551&limit=${keep()}`);
      if (!res.ok) throw new Error("HTTP " + res.status);
      for (const it of await res.json()) addQuake(it, false);
      renderAll();
    };
    const fetchTsunami = async () => {
      try {
        const res = await fetch(`${API}/history?codes=552&limit=1`);
        if (!res.ok) return;
        const it = (await res.json())[0];
        const t = it && Date.parse((it.time || "").replace(/\//g, "-").replace(" ", "T") + "+09:00");
        tsunami = (it && t && Date.now() - t < 6 * 3600 * 1000) ? it : null;   // 6時間以内の発表のみ
        renderTsunami();
      } catch {}
    };

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(async () => {
        try { await fetchHistory(); await fetchTsunami(); setStatus("poll", "1分ごと更新"); }
        catch { setStatus("err", "取得失敗"); }
      }, POLL_MS);
    };
    const stopPolling = () => { clearInterval(pollTimer); pollTimer = null; };

    const connect = () => {
      if (closed) return;
      try { ws = new WebSocket(WS_URL); } catch { startPolling(); return; }
      ws.onopen = () => { retry = 0; stopPolling(); setStatus("live", "LIVE"); fetchHistory().catch(() => {}); fetchTsunami(); };
      ws.onmessage = ev => {
        let it; try { it = JSON.parse(ev.data); } catch { return; }
        if (it.code === 551) { if (addQuake(it, true)) { renderAll(); ctx.bus.emit("quake:new", it); } }
        else if (it.code === 552) { tsunami = it; renderTsunami(); ctx.bus.emit("tsunami", it); }
        else if (it.code === 556) { showEew(it); if (!it.test && !it.cancelled) ctx.bus.emit("eew", it); }
        setStatus("live", "LIVE");
      };
      ws.onclose = ws.onerror = () => {
        if (closed) return;
        setStatus("poll", "再接続中");
        startPolling();
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, Math.min(60000, 3000 * 2 ** retry++));
      };
    };

    setStatus("", "接続中");
    (async () => {
      try { await fetchHistory(); setStatus("poll", "取得済み"); }
      catch { setStatus("err", "取得失敗"); $(".qList").replaceChildren(el("div", "empty", "地震情報を取得できませんでした")); }
      fetchTsunami();
      connect();
    })();

    return {
      onConfig() { quakes = quakes.slice(0, keep()); renderAll(); },
      refresh() { fetchHistory().catch(() => {}); fetchTsunami(); },
      destroy() { closed = true; clearInterval(pollTimer); clearTimeout(reconnectTimer); clearTimeout(eewTimer); try { ws?.close(); } catch {} },
    };
  },
};
