# 防災ダッシュボード

YouTube ライブ配信、地震情報(P2P地震情報 API)、天気予報(気象庁 JSON)を1画面に並べるダッシュボード。
機能は「ウィジェット」単位で追加できます。

## 構成

```
index.html              画面の骨組み
css/style.css           全体のスタイル(Dark Operations: 色・サイドバー・パネル・設定パネル)
css/widgets/*.css       ウィジェットごとのスタイル
js/main.js              本体(並べ方・表示切替・設定パネル)
js/core/                保存(store)・設定フォーム(settings)・ウィジェット間通信(bus)
js/widgets/index.js     表示するウィジェットの一覧 ← 追加時はここに1行
js/widgets/video.js     YouTube ライブ配信
js/widgets/quake.js     地震情報
js/widgets/weather.js   天気予報(気象庁 JSON)
js/widgets/_template.js 新規ウィジェットのひな形
```

## ウィジェットの追加手順

1. `js/widgets/_template.js` を `js/widgets/foo.js` にコピーして中身を書き換える。
2. `js/widgets/index.js` に `import foo from "./foo.js";` を足し、配列に `foo` を加える。

これだけで、バーに表示/非表示ボタンが増え、`settings` に書いた項目は⚙設定画面に自動で出ます。
並べ替え・サイズ調整(境界線のドラッグ)・設定の保存も自動で効きます。

## ウィジェットの形

```js
export default {
  id, title, icon(SVG文字列), defaultSize, styles, settings,
  mount(root, ctx) { ...; return { onConfig, refresh, onVisibility, destroy }; }
}
```

- `ctx.config` 現在の設定 / `ctx.setConfig(patch)` 保存
- `ctx.actions` パネル見出しの操作エリア(ボタン・プルダウンを置ける)
- `ctx.setStatus(level, text)` 見出し右のバッジと、画面上部の全体ステータスに反映(level: `ok` `info` `warn` `crit`)
- `ctx.setCount(n)` サイドバーに警報などの件数を出す
- `ctx.bus.on(name, fn)` / `ctx.bus.emit(name, data)` ウィジェット間の通知
- 1つのウィジェットが例外を出しても、そのパネルにエラーが出るだけで他は動きます。

## 使われているイベント

| 名前 | 出すもの | 内容 |
|---|---|---|
| `quake:new` | quake | 新しい地震情報(P2P地震情報 code 551) |
| `eew` | quake | 緊急地震速報(警報・テストと取消を除く) |
| `tsunami` | quake | 津波予報(code 552) |

アイデア例: `eew` を受けて警告音を鳴らすウィジェット、震度3以上で全画面を点滅させるウィジェット。

## 動かし方・公開

ES モジュールを使うため、ファイルを直接開く(`file://`)のではなくサーバー経由で開きます。

```
python -m http.server 8000     # → http://localhost:8000/
```

GitHub Pages ではそのまま動きます。YouTube の埋め込みも、通常の https で配信されていれば表示されます。
