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


/* Armazenamento zerado antes de cada teste.
   O jsdom é por ARQUIVO, não por teste: sem isto o token que um teste deixa em
   `sessionStorage` sobrevive para o seguinte, que então tentaria retomar uma
   sessão em vez de mostrar o login. Hoje isso se auto-curava (o token órfão
   levava 401 e caía no login), ou seja, os testes passavam escondendo uma
   ida e volta que ninguém pediu. */
beforeEach(() => {
  try { sessionStorage.clear(); localStorage.clear(); } catch { /* sem armazenamento no ambiente */ }
});
