#!/usr/bin/env node
// Makes the still pictures that a page shows while <solvarv-day> is being made: every one in `demo/stills.ts`, wide and tall, drawn by the
// component itself in headless Firefox, without its text and the sun's path. They go to `public/stills/`, which the site gets as it is.
//
//   node tools/stills.mjs                 all of them
//   node tools/stills.mjs --shape tall    only the tall ones (or wide)
//   node tools/stills.mjs --only winter   those whose names contain this (comma-separated)
//
// Run it again when the picture has changed so much that the stills no longer look like it. It needs ffmpeg.
import { execFile, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer as freePort } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "public/stills");
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const ONLY = option("only", "").split(",").filter(Boolean), SHAPE = option("shape", "");
const SHAPES = { wide: [1600, 900], tall: [720, 1520] };
// How high the sun goes, as the site's page has it (`fit` in its script), so that it does not jump when the still goes.
const CEILING = { wide: 0.86, tall: 0.7 };
const MOST = 88_000; // bytes in one picture
const FIREFOX = process.env.FIREFOX ?? ["C:/Program Files/Mozilla Firefox/firefox.exe", "/Applications/Firefox.app/Contents/MacOS/firefox"].find((p) => existsSync(p)) ?? "firefox";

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

/** The finest WebP of a picture that is small enough. */
async function shrink(png, webp) {
  for (let quality = 84; ; quality -= 5) {
    await run("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-preset", "photo", "-compression_level", "6", "-quality", String(quality), webp]);
    if (statSync(webp).size <= MOST || quality < 35) return quality;
  }
}

async function main() {
  const { createServer } = await import("vite");
  const at = await port();
  const server = await createServer({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error", server: { port: at, strictPort: true, host: "127.0.0.1", hmr: false, watch: null } });
  await server.listen();
  cleanups.push(() => server.close());
  const profile = mkdtempSync(join(tmpdir(), "solvarv-stills-ff-")), debug = await port();
  writeFileSync(join(profile, "user.js"), ['"remote.active-protocols", 1', '"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"toolkit.telemetry.reportingpolicy.firstRun", false',
    // Then it is at once what it is asked to be, and does not turn there.
    '"ui.prefersReducedMotion", 1'].map((p) => `user_pref(${p});`).join("\n"));
  const child = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(debug)], { stdio: "ignore", detached: process.platform !== "win32" });
  const work = mkdtempSync(join(tmpdir(), "solvarv-stills-"));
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
  const view = ([width, height]) => send("browsingContext.setViewport", { context, viewport: { width, height } });
  const page = async (body) => {
    const r = await send("script.evaluate", { expression: `(async () => { while (!window.solvarvReady) await new Promise((r) => setTimeout(r, 50)); ${body} })().then((x) => JSON.stringify(x ?? null))`, target: { context }, awaitPromise: true });
    if (r.error || r.result.type === "exception") throw new Error(r.message ?? r.result.exceptionDetails.text);
    return JSON.parse(r.result.result.value);
  };
  const shapes = Object.entries(SHAPES).filter(([name]) => !SHAPE || name === SHAPE);
  await view(shapes[0][1]);
  await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${at}/tools/perf.html`, wait: "complete" });
  const names = await page(`
    const { STILLS } = await import("/demo/stills.ts"), { SolvarvDay } = await import("/src/day.ts");
    const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
    window.built = performance.now();
    P.linkProgram = function (p) { window.built = performance.now(); return link.call(this, p); };
    // It is never told how long the graphics card was at work, or it would draw less sharply on a slow computer.
    P.clientWaitSync = function () { return this.CONDITION_SATISFIED; };
    customElements.define("solvarv-bare", class extends SolvarvDay {
      path = 0;
      touch = false;
      template() { return '<style>.scene { position: relative; width: 100%; height: 100vh; overflow: hidden; } canvas { position: absolute; inset: 0; width: 100%; height: 100%; }</style><div class="scene"><canvas></canvas></div>'; }
    });
    document.body.style.cssText = "margin: 0; overflow: hidden";
    window.stills = STILLS;
    const e = (window.bare = document.createElement("solvarv-bare"));
    e.setAttribute("calm", "");
    return STILLS.map((s) => s.name);`);
  const rounds = names.filter((n) => !ONLY.length || ONLY.some((o) => n.includes(o)));
  mkdirSync(OUT, { recursive: true });
  // Those of an earlier list go.
  for (const file of readdirSync(OUT)) if (!names.some((n) => Object.keys(SHAPES).some((s) => file === `${n}-${s}.webp`))) rmSync(join(OUT, file));
  const smaller = [];
  for (const [shape, size] of shapes) {
    await view(size);
    for (const name of rounds) {
      await page(`
        const s = window.stills.find((s) => s.name === ${JSON.stringify(name)}), e = window.bare;
        e.setAttribute("ceiling", "${CEILING[shape]}");
        for (const [k, v] of Object.entries({ lat: s.place.lat, lon: s.place.lon, timezone: s.place.timeZone, date: new Date(s.day * 864e5).toISOString().slice(0, 10), kp: s.kp,
          time: String(Math.floor(s.minute / 60)).padStart(2, "0") + ":" + String(s.minute % 60).padStart(2, "0") })) e.setAttribute(k, v);
        e.weather = { cloud: s.cloud, low: s.cloud, mid: 0, high: s.cloud / 2, wind: 2, direction: 250, at: Date.now() };
        const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
        const first = !e.isConnected;
        if (first) { document.body.append(e); while (!e.opened) await frames(5); }
        // Until every program that is in sight is there, and the moon's ground is painted.
        await frames(10);
        const quiet = first ? 4000 : 600, since = performance.now();
        while (performance.now() - Math.max(window.built, since) < quiet) await frames(5);
        // After a new date the camera waits half a second for more of them before it turns to the moon.
        for (const start = performance.now(); performance.now() - start < 1500; await frames(1)) e.wake();`);
      const png = join(work, `${name}-${shape}.png`);
      writeFileSync(png, Buffer.from((await send("browsingContext.captureScreenshot", { context, origin: "viewport" })).result.data, "base64"));
      smaller.push(shrink(png, join(OUT, `${name}-${shape}.webp`)).then((quality) => ({ file: `${name}-${shape}`, quality })));
    }
  }
  for (const { file, quality } of await Promise.all(smaller)) console.log(`${file.padEnd(28)} ${String(Math.round(readFileSync(join(OUT, `${file}.webp`)).length / 1000)).padStart(3)} kB, quality ${quality}`);
  const all = readdirSync(OUT);
  console.log(`${all.length} pictures, ${(all.reduce((sum, f) => sum + statSync(join(OUT, f)).size, 0) / 1e6).toFixed(1)} MB in all`);
  ws.close();
}
main().then(() => cleanUp()).then(() => process.exit(0), async (error) => {
  console.error(`stills: ${error.message}`);
  await cleanUp();
  process.exit(1);
});
