/** Writes the service worker after the build: it keeps every screen and the scanner on the phone. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Puts the security policy inside each page, so it holds on any host. It allows only the scripts of that page. */
function protect(path) {
  const html = readFileSync(path, "utf8");
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  const policy = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' ${[...new Set(inline)].join(" ")}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`;
  writeFileSync(path, html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${policy}"/>`));
}

const files = [];
const walk = (dir) => readdirSync(join("out", dir)).forEach((name) => {
  const path = join(dir, name);
  if (statSync(join("out", path)).isDirectory()) walk(path);
  else if (name.endsWith(".html")) { protect(join("out", path)); if (!/^404|_not-found/.test(path)) files.push("/" + path.replace(/index\.html$/, "")); }
  else if (!/\.(txt|map)$|^404|_not-found|^sw\.js$/.test(path)) files.push("/" + path.replace(/index\.html$/, ""));
});
walk("");
const hash = createHash("sha256");
files.sort().forEach((f) => hash.update(f).update(readFileSync(join("out", f.endsWith("/") ? f + "index.html" : f))));
// Check the installed build, including the JS wrapper used by the WASM scanner.
const critical = files.filter(f => f === "/verify/" || /\.(js|css|wasm)$/.test(f));
const digests = Object.fromEntries(critical.map(f => [f, createHash("sha256")
  .update(readFileSync(join("out", f.endsWith("/") ? f + "index.html" : f))).digest("hex")]));
const version = "btl-" + hash.digest("hex").slice(0, 12);
writeFileSync("out/sw.js", `const CACHE = ${JSON.stringify(version)};
const FILES = ${JSON.stringify(files)};
const EXPECTED = ${JSON.stringify(digests)};
async function available(cache, path) {
  try {
    const response = await cache.match(path);
    if (!response?.ok || response.redirected) return false;
    const hash = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("") === EXPECTED[path];
  } catch { return false; }
}
self.addEventListener("message", e => {
  if (e.data !== "check-offline" || !e.ports[0]) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const files = Object.keys(EXPECTED).filter(p => !p.endsWith(".wasm"));
    const app = files.includes("/verify/") && files.some(p => p.endsWith(".js")) &&
      (await Promise.all(files.map(p => available(cache, p)))).every(Boolean);
    const decoder = await available(cache, "/scan/zxing_reader.wasm");
    e.ports[0].postMessage({ app, decoder });
  })().catch(() => e.ports[0].postMessage({})));
});
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    const page = url.pathname.endsWith("/") ? url.pathname : url.pathname + "/";
    e.respondWith(fetch(e.request).catch(() => caches.match(page).then((r) => r ?? caches.match("/verify/"))));
  } else e.respondWith(caches.match(url.pathname).then((r) => r ?? fetch(e.request)));
});
`);
console.log(`sw.js keeps ${files.length} files, ${version}`);
