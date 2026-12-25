#!/usr/bin/env node
// Makes the ready-made pictures of the landing page: the ring, the Earth, the moon and the whole way round the lake, drawn by the components
// themselves in headless Firefox, from the lists in `demo/home-pictures.ts`. They go to `public/home/`. The day's own are made by `tools/stills.mjs`.
//
//   node tools/home-stills.mjs                      all of them
//   node tools/home-stills.mjs --only ring,moon     those whose names contain one of these
//
// Run it again when a component has changed so much that its pictures no longer look like it. It needs ffmpeg.
import { execFile, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer as freePort } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "public/home");
const args = process.argv.slice(2);
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : [""];
const FIREFOX = process.env.FIREFOX ?? ["C:/Program Files/Mozilla Firefox/firefox.exe", "/Applications/Firefox.app/Contents/MacOS/firefox"].find((p) => existsSync(p)) ?? "firefox";
// The size it is drawn in, what is kept of it (width, height, from the left, from the top), and the most bytes in one.
const KINDS = {
  ring: { view: [1040, 900], crop: [820, 760, 115, 140], most: 80_000 },
  earth: { view: [560, 560], most: 34_000 },
  moon: { view: [360, 360], most: 16_000 },
  round: { view: [2560, 400], crop: [2560, 256, 0, 92], most: 95_000 },
};

const run = promisify(execFile), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = () => new Promise((ok, no) => {
  const s = freePort().once("error", no).listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
const cleanups = [];
async function cleanUp() {
  while (cleanups.length) try { await cleanups.pop()(); } catch {}
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => cleanUp().then(() => process.exit(2)));

async function shrink(png, webp, { crop, most }) {
  for (let quality = 84; ; quality -= 5) {
    await run("ffmpeg", ["-y", "-loglevel", "error", "-i", png, ...(crop ? ["-vf", `crop=${crop.join(":")}`] : []), "-c:v", "libwebp", "-preset", "photo", "-compression_level", "6", "-quality", String(quality), webp]);
    if (statSync(webp).size <= most || quality < 35) return quality;
  }
}

async function main() {
  const { createServer } = await import("vite");
  const at = await port();
  const server = await createServer({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error", server: { port: at, strictPort: true, host: "127.0.0.1", hmr: false, watch: null } });
  await server.listen();
  cleanups.push(() => server.close());
  const profile = mkdtempSync(join(tmpdir(), "solvarv-home-ff-")), debug = await port();
  writeFileSync(join(profile, "user.js"), ['"remote.active-protocols", 1', '"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"toolkit.telemetry.reportingpolicy.firstRun", false',
    // Then each is at once what it is asked to be, and does not turn there.
    '"ui.prefersReducedMotion", 1'].map((p) => `user_pref(${p});`).join("\n"));
  const child = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(debug)], { stdio: "ignore", detached: process.platform !== "win32" });
  const work = mkdtempSync(join(tmpdir(), "solvarv-home-"));
  cleanups.push(() => rmSync(work, { recursive: true, force: true }), async () => {
    if (process.platform === "win32") execFileSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
    await sleep(1000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(500);
    ws = await new Promise((ok) => {
      const w = new WebSocket(`ws://127.0.0.1:${debug}/session`);
      w.onopen = () => ok(w);
      w.onerror = () => ok(null);
    });
  }
  if (!ws) throw new Error(`Firefox did not start (${FIREFOX})`);
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waits.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("session.new", { capabilities: {} });
  const context = (await send("browsingContext.getTree")).result.contexts[0].context;
  const page = async (body) => {
    const r = await send("script.evaluate", { expression: `(async () => { while (!window.solvarvReady) await new Promise((r) => setTimeout(r, 50)); ${body} })().then((x) => JSON.stringify(x ?? null))`, target: { context }, awaitPromise: true });
    if (r.error || r.result.type === "exception") throw new Error(r.message ?? r.result.exceptionDetails.text);
    return JSON.parse(r.result.result.value);
  };
  mkdirSync(OUT, { recursive: true });
  const smaller = [];
  for (const [kind, made] of Object.entries(KINDS)) {
    await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${at}/tools/perf.html`, wait: "complete" });
    // After the page is there: a new Firefox forgets a size it was given before.
    await send("browsingContext.setViewport", { context, viewport: { width: made.view[0], height: made.view[1] } });
    const names = await page(`
      const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
      window.built = performance.now();
      P.linkProgram = function (p) { window.built = performance.now(); return link.call(this, p); };
      P.clientWaitSync = function () { return this.CONDITION_SATISFIED; }; // never told that it is slow, or it would draw less sharply
      window.H = await import("/demo/home-pictures.ts");
      const { STILLS } = await import("/demo/stills.ts"), { sample } = await import("/demo/sample.ts"), { SolvarvDay } = await import("/src/day.ts"), { moonAt } = await import("/src/luna.ts");
      const day = 864e5, iso = (ms) => new Date(ms).toISOString();
      document.body.style.cssText = "margin: 0; overflow: hidden; background: #07080f; color-scheme: dark";
      customElements.define("solvarv-bare", class extends SolvarvDay {
        path = 0;
        touch = false;
        template() { return '<style>.scene { position: relative; width: 100%; height: 100vh; overflow: hidden; } canvas { position: absolute; inset: 0; width: 100%; height: 100%; }</style><div class="scene"><canvas></canvas></div>'; }
      });
      const e = (window.piece = document.createElement({ ring: "solvarv-year", earth: "solvarv-earth", moon: "solvarv-moon", round: "solvarv-bare" }[${JSON.stringify(kind)}]));
      const put = (all) => { for (const [k, v] of Object.entries(all)) e.setAttribute(k, v); };
      put({ calm: "" });
      window.jobs = {
        ring: () => H.RING_LATS.flatMap((lat) => H.RING_ENDS.map((end, i) => [\`ring-\${lat}-\${i}\`, () => {
          const last = Date.parse(end) / day;
          put({ lat, lon: 18, timezone: "Etc/GMT-1", from: iso((last - 364) * day).slice(0, 10), to: end });
          e.moments = sample(last, "Etc/GMT-1");
        }])),
        earth: () => H.EARTH_SIDES.flatMap((s) => H.EARTH_DATES.flatMap((date, i) => H.EARTH_HOURS.map((h) => [\`earth-\${s.name}-\${i}-\${h}\`, () => {
          put({ spin: 0, time: date + "T" + String(h).padStart(2, "0") + ":00:00Z" });
          e.face(s.lat, s.lon, false);
        }]))),
        moon: () => Array.from({ length: H.MOONS }, (_, i) => [\`moon-\${i}\`, () => {
          const from = Date.parse("2027-03-08T12:00:00Z"), off = (ms) => Math.abs(((moonAt(ms).age - i / H.MOONS + 1.5) % 1) - 0.5);
          let best = from;
          for (let ms = from; ms < from + 29.6 * day; ms += day / 24) if (off(ms) < off(best)) best = ms;
          put({ time: iso(best) });
        }]),
        round: () => STILLS.filter((s) => H.ROUND_NAMES.includes(s.name)).map((s) => ["round-" + s.name, async () => {
          // While it looks around it holds the time it had.
          if (e.isConnected) { e.peek(null); await new Promise((r) => setTimeout(r, 300)); }
          put({ lat: s.place.lat, lon: s.place.lon, timezone: s.place.timeZone, date: iso(s.day * day).slice(0, 10), kp: s.kp, ceiling: 0.86,
            time: String(Math.floor(s.minute / 60)).padStart(2, "0") + ":" + String(s.minute % 60).padStart(2, "0") });
          e.weather = { cloud: s.cloud, low: s.cloud, mid: 0, high: s.cloud / 2, wind: 2, direction: 250, at: Date.now() };
          // What there is to see in the middle: the noon sun in the south, and the northern lights in the north.
          setTimeout(() => e.peek({ turn: s.place.lat < 0 || s.kp ? 0 : 0.5, up: 0.5, zoom: 1 }), 500);
        }]),
      }[${JSON.stringify(kind)}]();
      // Only the picture: no words, and no more than fits.
      const plain = new CSSStyleSheet();
      plain.replaceSync(".text, .hours, .months, .names, .tip, .turns, .line, ul { visibility: hidden !important; }");
      e.style.cssText = ${JSON.stringify(kind)} === "ring" ? "width: 100vw; height: 100vh; --solvarv-height: 100vh" : "width: 100vw";
      window.plain = () => { const r = e.shadowRoot; if (!r.adoptedStyleSheets.includes(plain)) r.adoptedStyleSheets = [...r.adoptedStyleSheets, plain]; };
      return jobs.map(([name]) => name);`);
    if (!names.some((n) => ONLY.some((o) => n.includes(o)))) continue;
    let first = true;
    for (const [i, name] of names.entries()) {
      const wanted = ONLY.some((o) => name.includes(o));
      // The ring keeps the way it was turned first, so it always starts with the same one.
      if (!wanted && !(kind === "ring" && i === 0)) continue;
      await page(`
        const e = window.piece, frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
        await window.jobs[${i}][1]();
        if (!e.isConnected) document.body.append(e);
        window.plain();
        await frames(6);
        const quiet = ${first ? 4000 : kind === "round" ? 1100 : 150}, since = performance.now();
        while (performance.now() - Math.max(window.built, since) < quiet) await frames(3);
        // The ring draws by itself when it has something new, and is only waited for.
        for (const start = performance.now(); performance.now() - start < ${{ round: 1500, ring: 700 }[kind] ?? 250}; await frames(1)) e.wake?.();`);
      first = false;
      if (!wanted) continue;
      const png = join(work, `${name}.png`);
      writeFileSync(png, Buffer.from((await send("browsingContext.captureScreenshot", { context, origin: "viewport" })).result.data, "base64"));
      smaller.push(shrink(png, join(OUT, `${name}.webp`), made).then((quality) => console.log(`${name.padEnd(28)} ${Math.round(statSync(join(OUT, `${name}.webp`)).size / 1000)} kB, quality ${quality}`)));
      if (smaller.length % 8 === 0) await Promise.all(smaller);
    }
  }
  await Promise.all(smaller);
  const all = readdirSync(OUT);
  console.log(`${all.length} pictures, ${(all.reduce((sum, f) => sum + statSync(join(OUT, f)).size, 0) / 1e6).toFixed(1)} MB in all`);
  ws.close();
}
main().then(() => cleanUp()).then(() => process.exit(0), async (error) => {
  console.error(`home-stills: ${error.message}`);
  await cleanUp();
  process.exit(1);
});
