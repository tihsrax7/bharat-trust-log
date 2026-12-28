/** Writes the service worker after the build: it keeps every screen and the scanner on the phone. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const files = [];
const walk = (dir) => readdirSync(join("out", dir)).forEach((name) => {
  const path = join(dir, name);
  if (statSync(join("out", path)).isDirectory()) walk(path);
  else if (!/\.(txt|map)$|^404|_not-found|^sw\.js$/.test(path)) files.push("/" + path.replace(/index\.html$/, ""));
});
walk("");
const hash = createHash("sha256");
files.sort().forEach((f) => hash.update(f).update(readFileSync(join("out", f.endsWith("/") ? f + "index.html" : f))));
const version = "btl-" + hash.digest("hex").slice(0, 12);
writeFileSync("out/sw.js", `const CACHE = ${JSON.stringify(version)};
const FILES = ${JSON.stringify(files)};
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
