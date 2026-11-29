// ウィジェット同士をつなぐ小さなイベントバス。
// 例: 地震ウィジェットが bus.emit("eew", data) → 別のウィジェットが bus.on("eew", ...) で反応する。
export function createBus() {
  const handlers = new Map();
  return {
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name).add(fn);
      return () => handlers.get(name)?.delete(fn);       // 解除関数を返す
    },
    emit(name, data) {
      for (const fn of handlers.get(name) || []) {
        try { fn(data); } catch (e) { console.error(`[bus] ${name} handler failed`, e); }
      }
    },
  };
}
