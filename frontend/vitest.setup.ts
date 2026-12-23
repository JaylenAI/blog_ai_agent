import "@testing-library/jest-dom/vitest";

// jsdom 에는 <dialog> 를 여닫는 기능과 크기를 재는 기능이 없다.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute("open");
};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
