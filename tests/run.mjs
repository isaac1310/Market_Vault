/* Runs the app's logic suite without a browser:  node tests/run.mjs
   build.mjs calls the same function, so a failing check blocks a deploy. */
import { pathToFileURL } from "node:url";

export async function runLogicTests() {
  const kept = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => void kept.set(k, String(v))
  } });
  const { runSelfTest } = await import("../src/js/selftest.mjs");
  return runSelfTest();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await runLogicTests();
  for (const x of r.results) if (!x.ok) console.error("FAIL " + x.name + (x.note ? " — " + x.note : ""));
  console.log(`v${r.version}: ${r.total - r.failed}/${r.total} passed`);
  process.exit(r.failed ? 1 : 0);
}
