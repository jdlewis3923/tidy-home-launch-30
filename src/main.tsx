import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/tidy-motion-v2.css";
import './styles/fonts.css';
import { registerServiceWorker } from "./lib/register-sw";

// A stale or briefly unavailable code chunk (after an update or server restart)
// would otherwise leave a blank screen; reload once to fetch fresh files.
const RELOAD_KEY = "tidy:chunk-reload-at";
const recoverFromChunkError = () => {
  const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
};
window.addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  recoverFromChunkError();
});
window.addEventListener("unhandledrejection", (e) => {
  const msg = String((e.reason as Error)?.message ?? e.reason ?? "");
  if (/Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg)) {
    recoverFromChunkError();
  }
});


// Safety net: if a browser translator or extension still rewrites the page, React can
// try to remove/insert a node that was moved, throwing NotFoundError and blanking the
// screen. Ignore those impossible moves instead of crashing (well-known React workaround).
if (typeof Node === "function" && Node.prototype) {
  const origRemove = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return origRemove.call(this, child) as T;
  };
  const origInsert = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, newNode: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return newNode;
    return origInsert.call(this, newNode, ref) as T;
  };
}

const root = document.getElementById('root');
// The main sheet loads without blocking first paint (see vite.config.ts); render once it applies.
const mainCss = document.querySelector<HTMLLinkElement>("link[data-tidy-main-css]");
const cssReady = !mainCss || mainCss.media === "all" || mainCss.sheet
  ? Promise.resolve()
  : new Promise<void>((done) => {
      mainCss.addEventListener("load", () => { mainCss.media = "all"; done(); }, { once: true });
      mainCss.addEventListener("error", () => done(), { once: true });
    });
if (root) void cssReady.then(() => createRoot(root).render(<App />));

void registerServiceWorker();
