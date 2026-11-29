// 天気予報ウィジェット(気象庁 防災情報 JSON)。
// https://www.jma.go.jp/bosai/forecast/data/forecast/{予報区コード}.json を読み、
// 今日〜明後日(天気・気温・降水確率)と週間予報を表示する。
const URL = code => `https://www.jma.go.jp/bosai/forecast/data/forecast/${code}.json`;
const REFRESH_MS = 30 * 60 * 1000;      // 予報の発表は 5・11・17時ごと。30分おきの再取得で十分

const OFFICES = [
  ["016000", "北海道(石狩・空知・後志)"], ["011000", "北海道(宗谷)"], ["012000", "北海道(上川・留萌)"],
  ["013000", "北海道(網走・北見・紋別)"], ["014100", "北海道(釧路・根室)"], ["015000", "北海道(胆振・日高)"],
  ["017000", "北海道(渡島・檜山)"],
  ["020000", "青森県"], ["030000", "岩手県"], ["040000", "宮城県"], ["050000", "秋田県"], ["060000", "山形県"], ["070000", "福島県"],
  ["080000", "茨城県"], ["090000", "栃木県"], ["100000", "群馬県"], ["110000", "埼玉県"], ["120000", "千葉県"], ["130000", "東京都"], ["140000", "神奈川県"],
  ["150000", "新潟県"], ["160000", "富山県"], ["170000", "石川県"], ["180000", "福井県"], ["190000", "山梨県"], ["200000", "長野県"],
  ["210000", "岐阜県"], ["220000", "静岡県"], ["230000", "愛知県"], ["240000", "三重県"],
  ["250000", "滋賀県"], ["260000", "京都府"], ["270000", "大阪府"], ["280000", "兵庫県"], ["290000", "奈良県"], ["300000", "和歌山県"],
  ["310000", "鳥取県"], ["320000", "島根県"], ["330000", "岡山県"], ["340000", "広島県"], ["350000", "山口県"],
  ["360000", "徳島県"], ["370000", "香川県"], ["380000", "愛媛県"], ["390000", "高知県"],
  ["400000", "福岡県"], ["410000", "佐賀県"], ["420000", "長崎県"], ["430000", "熊本県"], ["440000", "大分県"], ["450000", "宮崎県"], ["460100", "鹿児島県"],
  ["471000", "沖縄県(沖縄本島)"], ["472000", "沖縄県(大東島)"], ["473000", "沖縄県(宮古島)"], ["474000", "沖縄県(八重山)"],
];

// 天気コード → 絵文字(正確な意味は天気の文章に出す。ここは目印)
const SUN = [100, 123, 124, 130, 131], SUN_CLOUD = [101, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 132];
const SUN_RAIN = [102, 103, 104, 105, 106, 107, 108, 120, 121, 122, 140], CLOUD_SUN = [201, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 231];
const icon = code => {
  const c = Number(code), h = Math.floor(c / 100);
  if (SUN.includes(c)) return "☀️";
  if (SUN_CLOUD.includes(c)) return "🌤️";
  if (SUN_RAIN.includes(c)) return "🌦️";
  if ([160, 170, 181].includes(c)) return "🌨️";
  if (c === 200) return "☁️";
  if (CLOUD_SUN.includes(c)) return "⛅";
  if (h === 1) return "🌤️";
  if (h === 2) return "🌧️";
  if (h === 3) return "🌧️";
  if (h === 4) return "❄️";
  return "❔";
};

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clean = s => (s || "").replace(/[\s　]+/g, " ").trim();          // 全角スペースを詰める
const num = v => (v === "" || v == null || Number.isNaN(Number(v))) ? null : Number(v);
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const dateOf = t => t.slice(0, 10);
const jstToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());   // "YYYY-MM-DD"
const dayDiff = (a, b) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
const mdw = d => { const dt = new Date(d + "T00:00:00Z"); return `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}(${WD[dt.getUTCDay()]})`; };
const rel = d => { const n = dayDiff(d, jstToday()); return n === 0 ? "今日" : n === 1 ? "明日" : n === 2 ? "明後日" : mdw(d); };

// JSON から表示用データを組み立てる
function build(data, cfg) {
  const [short, week] = data;
  const ts = short.timeSeries;
  const areas = ts[0].areas;
  const sub = areas.find(a => a.area.name === cfg.subarea) || areas[0];
  const stations = (ts[2]?.areas || []);
  const st = stations.find(a => a.area.name === cfg.station) || stations[0];
  const popArea = (ts[1]?.areas || []).find(a => a.area.code === sub.area.code) || ts[1]?.areas?.[0];

  const days = ts[0].timeDefines.map((t, i) => ({ date: dateOf(t), code: sub.weatherCodes[i], text: clean(sub.weathers[i]), pops: [], min: null, max: null }));
  const byDate = Object.fromEntries(days.map(d => [d.date, d]));
  // 降水確率(6時間ごと)
  (ts[1]?.timeDefines || []).forEach((t, i) => {
    const d = byDate[dateOf(t)]; if (!d || !popArea) return;
    const h = Number(t.slice(11, 13));
    d.pops.push({ label: `${h}-${h + 6}時`, v: num(popArea.pops[i]) });
  });
  // 気温: 00:00 が最低、09:00 が最高
  (ts[2]?.timeDefines || []).forEach((t, i) => {
    const d = byDate[dateOf(t)]; if (!d || !st) return;
    const v = num(st.temps[i]);
    if (t.slice(11, 13) === "00") d.min = v; else d.max = v;
  });

  // 週間(短期予報でカバーしていない日だけ)
  const weekly = [];
  if (week) {
    const w0 = week.timeSeries[0], w1 = week.timeSeries[1];
    const wa = w0.areas.find(a => a.area.code === sub.area.code) || w0.areas[0];
    const wst = (w1?.areas || []).find(a => a.area.name === (st?.area.name)) || w1?.areas?.[0];
    w0.timeDefines.forEach((t, i) => {
      const date = dateOf(t);
      if (byDate[date]) return;
      weekly.push({ date, code: wa.weatherCodes[i], pop: num(wa.pops?.[i]), min: num(wst?.tempsMin?.[i]), max: num(wst?.tempsMax?.[i]) });
    });
  }
  return { office: short.publishingOffice, report: short.reportDatetime, days, weekly, subs: areas.map(a => a.area.name), sub: sub.area.name, stations: stations.map(a => a.area.name), station: st?.area.name };
}

export default {
  id: "weather",
  title: "天気予報",
  icon: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4.5 12.5h7a2.5 2.5 0 0 0 .3-5 3.5 3.5 0 0 0-6.7-.8A3 3 0 0 0 4.5 12.5z"/></svg>',
  defaultSize: 30,
  styles: ["css/widgets/weather.css"],
  defaults: { subarea: "", station: "" },
  settings: [{
    key: "office", type: "select", default: "130000", label: "地域(都道府県・予報区)",
    options: OFFICES.map(([value, label]) => ({ value, label })),
    help: "細かい地域(東京地方・伊豆諸島など)と気温の観測地点は、天気パネル上部のプルダウンで選べます。",
  }],

  mount(root, ctx) {
    root.innerHTML = `<div class="body"></div>`;
    const head = ctx.actions, body = root.querySelector(".body");
    let data = null, timer = null, closed = false, loadedOffice = null;

    const select = (items, value, onChange) => {
      const s = document.createElement("select");
      for (const n of items) s.append(Object.assign(document.createElement("option"), { value: n, textContent: n, selected: n === value }));
      s.onchange = () => onChange(s.value);
      return s;
    };

    const render = () => {
      head.replaceChildren(); body.replaceChildren();
      if (!data) return;
      const v = build(data, ctx.config);
      const officeName = (OFFICES.find(o => o[0] === ctx.config.office) || [, ctx.config.office])[1];
      head.append(el("span", "pane-sub", officeName));
      if (v.subs.length > 1) head.append(select(v.subs, v.sub, x => { ctx.setConfig({ subarea: x }); render(); }));
      if (v.stations.length > 1) head.append(select(v.stations, v.station, x => { ctx.setConfig({ station: x }); render(); }));
      const rep = new Date(v.report);
      ctx.setStatus("ok", `${v.office} ${String(rep.getHours()).padStart(2, "0")}:${String(rep.getMinutes()).padStart(2, "0")}発表`);

      const grid = el("div", "days");
      for (const d of v.days) {
        const c = el("div", "day");
        const lbl = el("div", "lbl"); lbl.append(el("b", "", rel(d.date)), document.createTextNode(mdw(d.date)));
        const tmp = el("div", "tmp");
        tmp.append(el("span", "lo", d.min == null ? "--" : `${d.min}℃`), el("span", "sl", " / "), el("span", "hi", d.max == null ? "--" : `${d.max}℃`));
        const pops = el("div", "pops");
        for (const p of d.pops) pops.append(el("span", p.v >= 50 ? "hi" : "", `${p.label} ${p.v == null ? "--" : p.v + "%"}`));
        c.append(lbl, el("div", "ico", icon(d.code)), el("div", "txt", d.text), tmp, pops);
        grid.append(c);
      }
      body.append(grid);

      if (v.weekly.length) {
        const wk = el("div", "weekly"); wk.append(el("h4", "", "週間予報"));
        for (const d of v.weekly) {
          const r = el("div", "wk");
          const t = el("span", "t");
          t.append(el("span", "lo", d.min == null ? "--" : `${d.min}℃`), el("span", "sl", " / "), el("span", "hi", d.max == null ? "--" : `${d.max}℃`));
          t.className = "tmp";
          r.append(el("span", "d", mdw(d.date)), el("span", "i", icon(d.code)), el("span", "p", d.pop == null ? "" : `降水 ${d.pop}%`), t);
          wk.append(r);
        }
        body.append(wk);
      }
      body.append(el("div", "note", "出典: 気象庁ホームページ(防災情報XML/JSON)"));
    };

    const load = async () => {
      const code = ctx.config.office;
      try {
        const res = await fetch(URL(code));
        if (!res.ok) throw new Error("HTTP " + res.status);
        data = await res.json();
        if (closed) return;
        if (loadedOffice !== null && loadedOffice !== code) ctx.setConfig({ subarea: "", station: "" });   // 地域を変えたら細かい指定をリセット
        loadedOffice = code;
        render();
      } catch (e) {
        if (closed) return;
        ctx.setStatus("crit", "取得失敗");
        if (!data) { head.replaceChildren(); body.replaceChildren(el("div", "empty", `天気予報を取得できませんでした。\n(${e.message})\n再読込ボタンで再試行できます。`)); body.firstChild.style.whiteSpace = "pre-line"; }
      }
    };

    body.append(el("div", "empty", "読み込み中…"));
    load();
    timer = setInterval(load, REFRESH_MS);

    return {
      onConfig() { data = null; body.replaceChildren(el("div", "empty", "読み込み中…")); load(); },
      refresh: load,
      destroy() { closed = true; clearInterval(timer); },
    };
  },
};
