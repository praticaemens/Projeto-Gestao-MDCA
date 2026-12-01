import "@testing-library/jest-dom";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    constructor(callback) {
      this.callback = callback;
    }
    observe(target) {
      this.callback?.([{ target, contentRect: { width: 800, height: 300, top: 0, left: 0, right: 800, bottom: 300 } }], this);
    }
    unobserve() {}
    disconnect() {}
  };
}

