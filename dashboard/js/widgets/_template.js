// 新しいウィジェットのひな形。コピーして使います(README.md 参照)。
//   1. このファイルを js/widgets/<名前>.js としてコピーし、id / title / icon を書き換える
//   2. js/widgets/index.js に import と配列への追加を1行ずつ足す
export default {
  id: "example",              // 一意の英数字
  title: "サンプル",          // バーのボタンと設定画面に出る名前
  icon: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/></svg>',   // 14px の SVG(省略可)
  defaultSize: 30,            // 初期の幅(他のウィジェットとの比率)
  styles: [],                 // 必要なら ["css/widgets/example.css"]
  settings: [                 // 設定画面が自動で作られる(text / textarea / number / checkbox / select)
    { key: "message", type: "text", default: "こんにちは", label: "表示するメッセージ" },
  ],

  // root: このウィジェット専用の領域(DOM) / ctx.config: 現在の設定 / ctx.setConfig(patch): 設定を保存
  // ctx.bus.on("eew", fn) / ctx.bus.emit("名前", データ): 他のウィジェットと通信
  // ctx.actions: パネル見出しの操作エリア(ボタンやプルダウンを置ける)
  // ctx.setStatus("ok"|"info"|"warn"|"crit", "テキスト"): 見出し右のバッジと、画面上部の全体ステータスに反映
  // ctx.setCount(n): サイドバーに警報などの件数バッジを出す(0で消える)
  mount(root, ctx) {
    const p = document.createElement("p");
    p.style.cssText = "padding:16px";
    const render = () => { p.textContent = ctx.config.message; };
    render();
    root.append(p);

    const off = ctx.bus.on("eew", () => { p.textContent = "緊急地震速報を受信しました"; });

    return {                  // 以下はすべて省略可
      onConfig: render,       // 設定が保存されたとき
      refresh: render,        // 「再読込」ボタンが押されたとき
      onVisibility(visible) {},   // 表示/非表示が切り替わったとき
      destroy() { off(); },   // 後片付け(タイマー・通信の停止など)
    };
  },
};
