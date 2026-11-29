// 設定パネル。各ウィジェットの `settings` 定義からフォームを自動生成する。
// 対応する type: text / textarea / number / checkbox / select(options: [{value,label}])
const mkEl = (tag, props = {}, text) => Object.assign(document.createElement(tag), props, text != null ? { textContent: text } : {});

export function buildSettings(root, widgets, state, { onSave, onReset, onClose }) {
  root.replaceChildren();
  const hd = mkEl("div", { className: "set-h" });
  const close = mkEl("button", { className: "btn sm", type: "button" }, "閉じる");
  close.onclick = () => onClose?.();
  hd.append(mkEl("h2", {}, "設定"), close);
  root.append(hd);
  const inputs = [];   // { wid, s, input }

  for (const w of widgets) {
    if (!(w.settings || []).length) continue;
    const fs = mkEl("fieldset");
    fs.append(mkEl("legend", {}, w.title));
    for (const s of w.settings) {
      const val = state.config[w.id][s.key];
      let input;
      const label = mkEl("label", {}, s.label || s.key);
      if (s.type === "textarea") input = mkEl("textarea", { value: val ?? "", placeholder: s.placeholder || "" });
      else if (s.type === "number") input = mkEl("input", { type: "number", value: val ?? "", min: s.min ?? "", max: s.max ?? "" });
      else if (s.type === "checkbox") { input = mkEl("input", { type: "checkbox", checked: !!val }); label.prepend(input, " "); }
      else if (s.type === "select") {
        input = mkEl("select");
        for (const o of s.options || []) input.append(mkEl("option", { value: o.value, selected: String(o.value) === String(val) }, o.label));
      } else input = mkEl("input", { type: "text", value: val ?? "", placeholder: s.placeholder || "" });
      if (s.type === "checkbox") fs.append(label); else fs.append(label, input);
      if (s.help) fs.append(mkEl("small", {}, s.help));
      inputs.push({ wid: w.id, s, input });
    }
    root.append(fs);
  }
  if (!inputs.length) root.append(mkEl("div", {}, "設定できる項目はまだありません"));

  const row = mkEl("div", { className: "row" });
  const reset = mkEl("button", { className: "btn", type: "button" }, "すべて初期値に戻す");
  const save = mkEl("button", { className: "btn primary", type: "button" }, "保存して反映");
  reset.onclick = () => { if (confirm("レイアウトと設定をすべて初期値に戻します。よろしいですか?")) onReset(); };
  save.onclick = () => {
    const patches = {};
    for (const { wid, s, input } of inputs) {
      let v;
      if (s.type === "checkbox") v = input.checked;
      else if (s.type === "number") v = input.value === "" ? s.default : Number(input.value);
      else v = input.value.trim() === "" && s.default !== undefined ? s.default : input.value.trim();
      (patches[wid] ||= {})[s.key] = v;
    }
    onSave(patches);
  };
  row.append(reset, save);
  root.append(row);
}
