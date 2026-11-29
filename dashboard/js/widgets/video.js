// YouTube ライブ配信ウィジェット。配信は設定画面で何件でも追加できる(コード変更不要)。
const DEFAULT_SOURCES = [
  "ウェザーニュース | https://www.youtube.com/watch?v=2oCUnhel0YE",
  "NERV | https://www.youtube.com/watch?v=Odz4oWGT4NY",
].join("\n");

const parseVideoId = v => {
  v = (v || "").trim();
  const m = v.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(v) ? v : "";
};

// 「名前 | URL」を1行ずつ読む。名前を省略して URL だけの行も可。
const parseSources = text => (text || "").split("\n").map(l => l.trim()).filter(Boolean).map(line => {
  const i = line.indexOf("|");
  const name = i >= 0 ? line.slice(0, i).trim() : "";
  const id = parseVideoId(i >= 0 ? line.slice(i + 1) : line);
  return { name: name || id, id };
}).filter(s => s.id);

export default {
  id: "video",
  title: "ライブ映像",
  icon: "📺",
  defaultSize: 40,
  styles: ["css/widgets/video.css"],
  defaults: { current: "" },
  settings: [{
    key: "sources", type: "textarea", default: DEFAULT_SOURCES,
    label: "ライブ配信(1行に1つ:「名前 | URL または動画ID」)",
    help: "行を足すと切り替えボタンが増えます。ライブ配信のURLが変わったら、ここを書き換えてください。",
  }],

  mount(root, ctx) {
    const head = Object.assign(document.createElement("div"), { className: "vHead" });
    const frame = Object.assign(document.createElement("div"), { className: "vFrame" });
    root.append(head, frame);
    let sources = [], visible = true;

    const loadFrame = () => {
      frame.replaceChildren();
      if (!visible) return;
      const s = sources.find(x => x.name === ctx.config.current);
      if (!s) { frame.append(Object.assign(document.createElement("div"), { className: "empty", textContent: "⚙設定でライブ配信を追加してください" })); return; }
      const f = document.createElement("iframe");
      f.src = `https://www.youtube.com/embed/${s.id}?autoplay=1&mute=1&playsinline=1&rel=0`;
      f.title = s.name;
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      frame.append(f);
    };

    const render = () => {
      sources = parseSources(ctx.config.sources);
      if (!sources.some(s => s.name === ctx.config.current)) ctx.setConfig({ current: sources[0]?.name || "" });
      head.replaceChildren(...sources.map(s => {
        const b = Object.assign(document.createElement("button"), { textContent: s.name });
        b.classList.toggle("on", s.name === ctx.config.current);
        b.onclick = () => { ctx.setConfig({ current: s.name }); head.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); loadFrame(); };
        return b;
      }));
      loadFrame();
    };
    render();

    return {
      onConfig: render,
      refresh: loadFrame,
      onVisibility(v) { visible = v; loadFrame(); },   // 非表示の間は読み込みを止める(音・通信を止める)
      destroy() { frame.replaceChildren(); },
    };
  },
};
