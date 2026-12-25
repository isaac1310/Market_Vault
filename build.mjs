/* Build famCart from src/. No dependencies.
 *
 *   src/index.html + src/styles/ + src/js/  ──┬──> deploy/index.html  (+ sw.js, manifest, icons, fonts)
 *                                             └──> vault-mart.html    (standalone: one file)
 *
 * Nothing in deploy/ is edited by hand or committed — Vercel runs this on every
 * push. The logic suite runs first, so a failing check cannot ship.
 *
 *   node build.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { createHash } from "node:crypto";
import { runLogicTests } from "./tests/run.mjs";
import { APP_NAME } from "./src/js/version.mjs";

const OUT = "deploy";
const ASSETS = "assets";

const tests = await runLogicTests();
if (tests.failed) throw new Error("logic checks failed:\n  " + tests.results.filter((r) => !r.ok).map((r) => r.name).join("\n  "));
const version = tests.version;

/* ---- bundle ----
   Modules are joined, dependencies first, into one function. That only works
   while every top-level name is unique and there are no import cycles, so both
   are errors here rather than surprises in the browser. */
function bundle(entry) {
  const done = new Set(), active = [], owner = new Map(), parts = [];
  (function visit(file) {
    if (done.has(file)) return;
    if (active.includes(file)) throw new Error("import cycle: " + [...active, file].join(" → "));
    active.push(file);
    const src = readFileSync(file, "utf8");
    const body = src.replace(/^import\s+\{([^}]*)\}\s+from\s+"([^"]+)";[ \t]*\n/gm, (_, names, from) => {
      if (/\sas\s/.test(names)) throw new Error(file + ": renamed imports are not supported");
      const dep = normalize(join(dirname(file), from));
      visit(dep);
      for (const n of names.split(",").map((x) => x.trim()).filter(Boolean))
        if (owner.get(n) !== dep) throw new Error(`${file}: "${n}" is not declared in ${dep}`);
      return "";
    }).replace(/^export (?=var |function |const |let )/gm, "");
    if (/^(import|export)\b/m.test(body)) throw new Error(file + ": unsupported import/export form");
    for (const m of body.matchAll(/^(?:var|let|const|function) ([\w$]+)/gm)) {
      if (owner.has(m[1])) throw new Error(`"${m[1]}" is declared in both ${owner.get(m[1])} and ${file}`);
      owner.set(m[1], file);
    }
    parts.push(`/* ==== ${file} ==== */\n${body.trim()}\n`);
    active.pop(); done.add(file);
  })(normalize(entry));
  return `"use strict";\n(function () {\n${parts.join("\n")}\n})();`;
}
const script = bundle("src/js/main.mjs");
new Function(script);
/* The check above reads the first name of a line only, and "var a = 1, b = 2" can
   take over another module's b without a word. Read as `let`, it is a syntax error. */
new Function(script.replace(/^var /gm, "let "));
const styles = ["fonts", "app", "looks"].map((n) => readFileSync(`src/styles/${n}.css`, "utf8")).join("\n");
/* An icon's address carries a hash of the picture. Chrome 144+ does not look at a
   home screen icon again while its address is the same, so 8.2.1 went live with
   new drawings under the old names and phones kept the old icon. */
const icons = Object.fromEntries(["icon-192.png", "icon-512.png"].map((f) =>
  [f, f.replace(".png", "-" + createHash("sha256").update(readFileSync(join(ASSETS, f))).digest("hex").slice(0, 8) + ".png")]));

const app = readFileSync("src/index.html", "utf8")
  .replaceAll("./icon-192.png", "./" + icons["icon-192.png"])
  .replace("/*NAME*/", () => APP_NAME)
  .replace("/*STYLES*/", () => "\n" + styles)
  .replace("/*SCRIPT*/", () => "\n" + script + "\n");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "fonts"), { recursive: true });

/* ---- 1. hosted build ---- */
writeFileSync(join(OUT, "index.html"), app);

/* firebase-sync.js is the vendored SDK the lists load when someone signs in: see README */
copyFileSync(join(ASSETS, "firebase-sync.js"), join(OUT, "firebase-sync.js"));
for (const f in icons) copyFileSync(join(ASSETS, f), join(OUT, icons[f]));
const fonts = readdirSync(join(ASSETS, "fonts")).filter((f) => f.endsWith(".woff2"));

/* Every font the CSS points at must exist. A dangling @font-face does not
   error — it 404s on every visit and the glyph range silently falls back to a
   system font. Bold Hebrew shipped that way once; the build refuses it now. */
const referenced = [...app.matchAll(/url\(\.\/fonts\/([^)]+)\)/g)].map((m) => m[1]);
const missing = referenced.filter((f) => !fonts.includes(f));
if (missing.length) throw new Error("@font-face points at fonts that are not in assets/fonts: " + missing.join(", "));
const unreferenced = fonts.filter((f) => !referenced.includes(f));
if (unreferenced.length) console.warn("  ! fonts present but unreferenced by any @font-face: " + unreferenced.join(", "));
for (const f of fonts) copyFileSync(join(ASSETS, "fonts", f), join(OUT, "fonts", f));

writeFileSync(join(OUT, "manifest.webmanifest"), JSON.stringify({
  name: APP_NAME + " · קניות ומחירים",
  short_name: APP_NAME,
  lang: "he",
  dir: "rtl",
  start_url: "./",
  scope: "./",
  display: "standalone",
  orientation: "portrait",
  background_color: "#e9ddc9",
  theme_color: "#e9ddc9",
  icons: [
    { src: "./" + icons["icon-192.png"], sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "./" + icons["icon-512.png"], sizes: "512x512", type: "image/png", purpose: "any maskable" }
  ]
}, null, 2) + "\n");

/* the precache list is derived from the files actually present, so fonts can
   be added or removed without anyone remembering to edit the worker */
const precache = ["./", "./index.html", "./manifest.webmanifest", "./firebase-sync.js"]
  .concat(Object.values(icons).map((f) => "./" + f), fonts.map((f) => "./fonts/" + f));

/* every icon the page and the manifest name must exist, under its hashed name */
for (const text of [app, readFileSync(join(OUT, "manifest.webmanifest"), "utf8")])
  for (const [, f] of text.matchAll(/"\.\/(icon-[^"]+)"/g))
    if (!Object.values(icons).includes(f) || !existsSync(join(OUT, f))) throw new Error("the icon has no hashed file: " + f);

writeFileSync(join(OUT, "sw.js"), `"use strict";
/* generated by build.mjs — do not edit */
var CACHE = "market-vault-${version}";
var ASSETS = ${JSON.stringify(precache, null, 2)};

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return c.add(u).catch(function () { /* a missing asset must not fail install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (ev) {
  var req = ev.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  /* the page is network-first so a redeploy lands on next load; assets are cache-first */
  var isDoc = req.mode === "navigate" || /\\.html$/.test(new URL(req.url).pathname);
  if (isDoc) {
    /* with weak reception the network may take a minute to give up: the page kept
       from last time opens after a few seconds, and the new one waits for next time */
    var fresh = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    function kept() { return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); }); }
    ev.waitUntil(fresh.catch(function () {}));
    ev.respondWith(Promise.race([
      fresh.catch(kept),
      new Promise(function (done) { setTimeout(function () { kept().then(function (hit) { if (hit) done(hit); }); }, 4000); })
    ]));
    return;
  }

  ev.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        /* never hand the app shell to an <img>/<script>/manifest request */
        return Response.error();
      });
    })
  );
});
`);

/* ---- 2. standalone build ---- */
const icon = "data:image/png;base64," + readFileSync(join(ASSETS, "icon-192.png")).toString("base64");
const inlineManifest = "data:application/manifest+json," + encodeURIComponent(JSON.stringify({
  name: APP_NAME + " · קניות ומחירים",
  short_name: APP_NAME,
  lang: "he", dir: "rtl", display: "standalone",
  background_color: "#e9ddc9", theme_color: "#e9ddc9",
  icons: [{ src: icon, sizes: "192x192", type: "image/png" }]
}));

let standalone = app
  .replace('<link rel="manifest" href="./manifest.webmanifest">', `<link rel="manifest" href="${inlineManifest}">`)
  .replace(`<link rel="apple-touch-icon" href="./${icons["icon-192.png"]}">`, `<link rel="apple-touch-icon" href="${icon}">`)
  .replace(`<link rel="icon" href="./${icons["icon-192.png"]}">`, `<link rel="icon" href="${icon}">`);

if (standalone.includes('href="./manifest.webmanifest"') || standalone.includes('href="./icon-'))
  throw new Error("standalone build still references external files");

writeFileSync("vault-mart.html", standalone);

console.log(`built v${version} → ${OUT}/ (${fonts.length} fonts) + vault-mart.html`);
