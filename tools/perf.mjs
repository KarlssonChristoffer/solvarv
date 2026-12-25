#!/usr/bin/env node
// Measures how heavy <solvarv-day> is for the browser, in headless Firefox, and compares it with
// another version (by default origin/main). Firefox builds shaders in its graphics process, with
// nothing else drawn meanwhile, so it shows the costs that other browsers hide.
//
//   npm run perf                      this checkout against origin/main
//   npm run perf -- --base v0.1.2     against another git ref
//   npm run perf -- --no-base         this checkout only
//   npm run perf -- --only builds     builds, first, frames (comma-separated)
//   npm run perf -- --scenes camp     only the scenes whose names contain this (comma-separated)
//   npm run perf -- --only frames --zoom 2,8   also the frames zoomed in so many times
//   npm run perf -- --programs shore  builds only the programs whose names contain this (comma-separated)
//
// It measures:
//   builds  every program the picture builds, cold: the fastest of three builds, each from a changed source so no cache helps
//   first   how long the still picture and the live one take to appear, on a polar noon and on a clear day looking south, and
//           how long the page is frozen meanwhile. --trace also says when each program was begun
//   steps   the freezes while the date is stepped through a year, with made-up weather and northern lights
//   frames  the graphics card's time per frame, in milliseconds per megapixel, for a few scenes
//
// It fails (exit code 1) when a program takes longer than 2 s to build (it warns from 1.5 s), or when this checkout
// is clearly heavier than the base. Exit code 2 means the tool itself went wrong.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer as freePort } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const BASE = args.includes("--no-base") ? null : option("base", "origin/main");
const ONLY = new Set(option("only", "builds,first,steps,frames").split(","));
const WIDTH = Number(option("width", 3440)); // the user's screen
const HEIGHT = Number(option("height", 1400));
// Budgets. A build freezes Firefox for as long as it takes; split a program instead of growing it.
// Builds vary by a few hundred ms from run to run, so it warns well before it fails.
const BUILD_MS = Number(option("budget-build", 2000));
const BUILD_WARN = Number(option("warn-build", 1500));
// This checkout may be this much heavier than the base before it fails: noise is a few per cent.
const SLACK = Number(option("slack", 1.15));
// And a frame with a part of the picture enlarged as much dearer than one of all of it.
const ZOOM_SLACK = Number(option("zoom-slack", 1.2));
const FIREFOX = process.env.FIREFOX ?? [
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "C:/Program Files (x86)/Mozilla Firefox/firefox.exe",
  "/Applications/Firefox.app/Contents/MacOS/firefox",
].find((p) => existsSync(p)) ?? "firefox";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanups = [];
async function cleanUp() {
  while (cleanups.length) {
    try { await cleanups.pop()(); } catch {}
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => cleanUp().then(() => process.exit(2)));

function port() {
  return new Promise((ok, no) => {
    const s = freePort().once("error", no).listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

function kill(child) {
  if (!child?.pid || child.exitCode !== null) return;
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL");
  }
}

/** Headless browsers left running load the computer and make every number here wrong. */
function checkMachine() {
  if (process.platform !== "win32") return;
  try {
    const out = execFileSync("powershell", ["-NoProfile", "-Command",
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(msedge|chrome|firefox)\\.exe$' -and $_.CommandLine -match '--headless' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.Name + ' ' + $_.ProcessId }"],
    { encoding: "utf8" }).trim();
    if (out) {
      const lines = out.split(/\r?\n/);
      console.warn(`Warning: ${lines.length} headless browser(s) already running, which can slow the computer and skew these numbers:`);
      for (const line of lines.slice(0, 8)) console.warn(`  ${line}`);
      console.warn("  Stop them first if they are not in use.\n");
    }
  } catch {}
}

/** A dev server for a checkout, with the measuring page in it. */
async function serve(root) {
  const { createServer } = await import("vite");
  const at = await port();
  const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", clearScreen: false, server: { port: at, strictPort: true, host: "127.0.0.1", hmr: false, watch: { ignored: ["**/.perf-base-*/**"] } } });
  await server.listen();
  cleanups.push(() => server.close());
  return `http://127.0.0.1:${at}/tools/perf.html`;
}

/** True if there is a link anywhere under a folder. Deleting a folder with a link in it can delete
 *  what the link points to: on Windows `git worktree remove --force` followed a link to the shared
 *  node_modules and deleted packages in it. */
function hasLink(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, entry.name);
    if (lstatSync(at).isSymbolicLink() || entry.isSymbolicLink()) return true;
    if (entry.isDirectory() && hasLink(at)) return true;
  }
  return false;
}

/** Another version, checked out on the side. It lies inside this checkout, so that Node finds this
 *  checkout's packages from it by itself: no link to them is made. */
function checkOut(ref) {
  const dir = mkdtempSync(join(ROOT, ".perf-base-"));
  rmSync(dir, { recursive: true, force: true });
  execFileSync("git", ["worktree", "add", "--detach", dir, ref], { cwd: ROOT, stdio: "ignore" });
  cleanups.push(() => {
    if (hasLink(dir)) {
      console.warn(`\nLeft ${dir} in place: it has a link in it, and deleting it could delete what the link points to.`);
      return;
    }
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: ROOT, stdio: "ignore" });
  });
  // The base may be older than the measuring page.
  copyFileSync(join(ROOT, "tools/perf.html"), join(dir, "tools/perf.html"));
  return dir;
}

/** Headless Firefox on a throwaway profile, driven over WebDriver BiDi. */
async function firefox(url) {
  const profile = mkdtempSync(join(tmpdir(), "solvarv-perf-ff-"));
  writeFileSync(join(profile, "user.js"), [
    'user_pref("remote.active-protocols", 1);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    // The graphics card's timer, which Firefox keeps from ordinary pages.
    'user_pref("webgl.enable-privileged-extensions", true);',
    // Its warnings would go to this console.
    'user_pref("webgl.max-warnings-per-context", 0);',
  ].join("\n"));
  const at = await port();
  const child = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(at), "--width", String(WIDTH), "--height", String(HEIGHT)], { stdio: "ignore", detached: process.platform !== "win32" });
  const close = async () => {
    kill(child);
    await sleep(1000);
    // Windows can hold on to the files after Firefox is gone. What was measured counts anyway.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
    catch { console.warn(`\nLeft ${profile} in place: Windows would not let go of it.`); }
  };
  cleanups.push(close);
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(500);
    try {
      ws = await new Promise((ok, no) => {
        const w = new WebSocket(`ws://127.0.0.1:${at}/session`);
        w.onopen = () => ok(w);
        w.onerror = no;
      });
    } catch {}
  }
  if (!ws) throw new Error(`Firefox did not start (${FIREFOX})`);
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waits.get(d.id)?.(d);
  };
  const send = (method, params = {}) => new Promise((r) => {
    waits.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send("session.new", { capabilities: {} });
  const context = (await send("browsingContext.getTree", {})).result.contexts[0].context;
  await send("browsingContext.navigate", { context, url, wait: "complete" });
  return {
    /** Runs an async function body on the page and gives back what it returns, as JSON. */
    async run(body, limit) {
      const answer = send("script.evaluate", { expression: `(async () => { await new Promise((r) => { const t = () => window.solvarvReady ? r() : setTimeout(t, 50); t(); }); ${PAGE}\n${body} })().then(JSON.stringify)`, target: { context }, awaitPromise: true });
      const r = await Promise.race([answer, sleep(limit).then(() => null)]);
      if (!r) throw new Error(`the page took longer than ${limit / 1000} s`);
      if (r.result?.type === "exception" || r.error) throw new Error(r.result?.exceptionDetails?.text ?? r.message ?? JSON.stringify(r));
      return JSON.parse(r.result.result.value);
    },
    async close() {
      ws.close();
      await close();
      cleanups.splice(cleanups.indexOf(close), 1);
    },
  };
}

// What every measurement has on the page.
const PAGE = String.raw`
const W = window, P = WebGL2RenderingContext.prototype;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));
/** The source with one number changed, so that no cache of the browser or the driver has it. */
const salt = (src) => {
  const out = /\bout\s+(?:(?:high|medium|low)p\s+)?vec4\s+(\w+)\s*;/.exec(src);
  const main = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)/;
  if (!out || !main.test(src)) return src + "\n// " + Math.random();
  return src.replace(main, "void main_perf_salt()") + "\nvoid main() { main_perf_salt(); " + out[1] + ".a = min(" + out[1] + ".a, " + (1 - Math.random() * 1e-6).toFixed(9) + "); }\n";
};
const H = (low, mid, high, more) => ({ cloud: Math.max(low, mid, high), wind: 4, direction: 270, at: Date.now(), ahead: [{ at: Date.now(), low, mid, high }], ...more });
const STOCKHOLM = { lat: 59.33, lon: 18.07, tz: "Europe/Stockholm" };
const KIRUNA = { lat: 67.85, lon: 20.22, tz: "Europe/Stockholm" };
const SCENES = {
  "marsh at dawn": { ...STOCKHOLM, date: "2026-04-08", time: "06:25", weather: H(0.05, 0, 0.05, { wind: 1 }) },
  "west shore at sunset": { ...STOCKHOLM, date: "2026-09-15", time: "18:30", weather: H(0.05, 0, 0.05, { wind: 1 }) },
  "clear day": { ...STOCKHOLM, date: "2026-07-10", time: "14:00", weather: H(0.05, 0, 0.05, { wind: 1 }) },
  // The camera looks up, with only sky in the picture.
  "sun overhead": { lat: -0.18, lon: -78.47, tz: "America/Guayaquil", date: "2026-12-21", time: "12:12", weather: H(0.3, 0, 0.1) },
  "heaped clouds": { ...STOCKHOLM, date: "2026-07-10", time: "14:00", weather: H(0.4, 0, 0.1) },
  "rain and gale": { ...STOCKHOLM, date: "2026-07-10", time: "15:00", weather: H(0.9, 0.6, 0.3, { rain: 3, wind: 14, code: 63 }) },
  "thunder": { ...STOCKHOLM, date: "2026-07-10", time: "15:00", weather: H(0.5, 0.3, 0.2, { rain: 3, code: 95, cape: 1500 }) },
  "mackerel sky": { ...STOCKHOLM, date: "2026-07-10", time: "09:00", weather: H(0.2, 0.5, 0.2, { wind: 9 }) },
  "fog": { ...STOCKHOLM, date: "2026-07-10", time: "06:00", weather: H(0.7, 0.2, 0.1, { code: 45, visibility: 300 }) },
  "glitter on snow": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: H(0.05, 0, 0.05, { wind: 1, snow: 0.3 }) },
  "summer evening": { ...STOCKHOLM, date: "2026-07-05", time: "20:30", weather: H(0.05, 0.1, 0.1, { wind: 1 }) },
  "blizzard": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: H(1, 0.8, 0.5, { wind: 13, snow: 0.3, snowfall: 2.5 }) },
  "swifts at dusk": { ...STOCKHOLM, date: "2026-07-10", time: "21:15", weather: H(0.05, 0, 0.05, { wind: 1 }) },
  // Early on a summer morning, against the sun, when all that grows round the camp throws long shadows.
  "camp at dawn": { ...STOCKHOLM, date: "2026-06-24", time: "04:50", weather: H(0.05, 0, 0.05, { wind: 1 }) },
  // Looking to the north-north-east, where the camp fire burns.
  "camp": { ...STOCKHOLM, date: "2026-08-12", time: "02:30", kp: 0, weather: H(0.05, 0, 0.05, { wind: 1 }) },
  "northern lights": { ...KIRUNA, date: "2026-12-18", time: "22:00", kp: 7, weather: H(0.05, 0, 0, { wind: 1 }) },
};
const ONLY_SCENES = ${JSON.stringify(option("scenes", "").split(",").filter(Boolean))};
if (ONLY_SCENES.length) for (const name of Object.keys(SCENES)) if (!ONLY_SCENES.some((p) => name.includes(p))) delete SCENES[name];
/** What each program draws, by its name in src/scene-day.ts. */
const DRAWS = { LANDSCAPE: "whole picture", LAKE: "lake", NEAR: "near point's spruces", BANK: "near point", GROUND: "headland's ground", HOMELAND: "headland", HOMEWOOD: "headland's birches", HOMEFRONT: "headland's pines and grass",
  LIT: "camp fire's light", CAMP: "camp", BLAZE: "camp fire", INLET: "inlet", GROVE: "undergrowth", BACK: "sky behind", HEAPS: "low clouds", STORM: "thunderhead", HEAVENS: "sky and high clouds", HILLS: "mountains", WOOD: "far shore's trees", FAR: "far shore",
  SKERRIES: "islets", STONE: "west shore's rock", LEDGE: "west shore", PINED: "west shore's pine", MARSH: "marsh", TUFTS: "marsh's tufts", LIGHTS: "northern lights", FLOCK: "birds", FROZEN: "frozen lake", WILD: "animals", SONGS: "songbirds", BUGS: "insects",
  SUNNY: "sunlight in the air", FALLING: "rain, snow, fog" };
/** A program as it is written, without what src/gl.ts puts in it. */
const bare = (fs) => fs.replace(/#version 300 es|precision highp (?:float|sampler2D);|uniform highp (?:int uLoopZero|float uNever);| \+ uLoopZero|if \(isnan\(uNever\)\) return;/g, "").replace(/\s+/g, "");
const programs = new Map(Object.entries(await import("/src/scene-day.ts").catch(() => ({}))).filter(([, v]) => typeof v === "string").map(([name, v]) => [bare(v), DRAWS[name] || name]));
const label = (fs) => programs.get(bare(fs)) || (/uSheds/.test(fs) ? "growing the trees" : "other");
/** A day picture as wide as the window. */
const picture = (o, inside) => {
  const e = document.createElement("solvarv-day");
  e.setAttribute("lat", o.lat);
  e.setAttribute("lon", o.lon);
  e.setAttribute("timezone", o.tz);
  e.setAttribute("date", o.date);
  e.setAttribute("time", o.time);
  if (o.kp) e.setAttribute("kp", o.kp);
  e.style.cssText = "display:block;width:" + innerWidth + "px;--solvarv-height:" + Math.round(innerWidth / 2.6) + "px";
  if (inside) e.append(inside);
  document.body.append(e);
  if (o.weather) e.weather = o.weather;
  return e;
};
`;

// Records every program the picture builds in each scene, then builds each again, cold.
const BUILDS = String.raw`
const made = [], shaders = new WeakMap(), kinds = new WeakMap(), parts = new WeakMap();
let recording = true, lastLink = 0, scene = "";
for (const [name, wrap] of Object.entries({
  createShader: (real) => function (kind) { const s = real.call(this, kind); kinds.set(s, kind); return s; },
  shaderSource: (real) => function (s, src) { shaders.set(s, src); return real.call(this, s, src); },
  attachShader: (real) => function (p, s) { if (!parts.has(p)) parts.set(p, []); parts.get(p).push(s); return real.call(this, p, s); },
  linkProgram: (real) => function (p) {
    if (recording) {
      const list = parts.get(p) || [];
      const vs = list.find((s) => kinds.get(s) === this.VERTEX_SHADER), fs = list.find((s) => kinds.get(s) === this.FRAGMENT_SHADER);
      if (vs && fs) made.push({ vs: shaders.get(vs), fs: shaders.get(fs), scene });
      lastLink = performance.now();
    }
    return real.call(this, p);
  },
})) P[name] = wrap(P[name]);
for (const [name, o] of Object.entries(SCENES)) {
  scene = name;
  const e = picture(o);
  const start = performance.now();
  lastLink = start;
  // A scene is done when nothing new has been built for a few seconds.
  while (performance.now() - Math.max(lastLink, start + 4000) < 7000 && performance.now() - start < 60000) await wait(250);
  e.remove();
  await wait(300);
}
recording = false;
const unique = new Map();
for (const m of made) {
  const key = m.vs + "\u0000" + m.fs;
  if (!unique.has(key)) unique.set(key, { ...m, scenes: new Set() });
  unique.get(key).scenes.add(m.scene);
}
const result = [];
for (const p of unique.values()) {
  if (PROGRAMS.length && !PROGRAMS.some((n) => label(p.fs).includes(n))) continue;
  const times = [];
  let error = "";
  for (let i = 0; i < 3; i++) {
    const gl = document.createElement("canvas").getContext("webgl2");
    const t0 = performance.now();
    const program = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, p.vs], [gl.FRAGMENT_SHADER, salt(p.fs)]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) error = (gl.getProgramInfoLog(program) || "did not link").slice(0, 300);
    times.push(performance.now() - t0);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    await wait(200);
  }
  result.push({ label: label(p.fs), kb: Math.round(p.fs.length / 1024), ms: Math.round(Math.min(...times)), scenes: [...p.scenes], error });
}
return result;
`;

// A new picture appearing with a still picture over it, as on the site, and for the first scene then the date stepped
// through a year twice a second. OPENING is its scene.
const STEPS = String.raw`
const probe = document.createElement("canvas").getContext("webgl2"), px = new Uint8Array(4);
// Every fragment shader is changed a little, so that none comes from a cache: a first visit.
const fragments = new WeakSet(), create = P.createShader, source = P.shaderSource, link = P.linkProgram, attach = P.attachShader;
const named = new WeakMap(), links = [];
let t0 = performance.now();
P.createShader = function (kind) { const s = create.call(this, kind); if (kind === this.FRAGMENT_SHADER) fragments.add(s); return s; };
P.shaderSource = function (s, src) { if (fragments.has(s)) named.set(s, label(src)); return source.call(this, s, fragments.has(s) ? salt(src) : src); };
P.attachShader = function (p, s) { if (named.has(s)) named.set(p, named.get(s)); return attach.call(this, p, s); };
P.linkProgram = function (p) { links.push([Math.round(performance.now() - t0), named.get(p)]); return link.call(this, p); };
const draw = P.drawArrays;
let drew = null;
// Two frames of the picture this far from one another are a standstill, whatever the reason.
let last = 0, halt = 0;
P.drawArrays = function (...a) {
  if (this !== probe && this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
    drew ||= this;
    const now = performance.now();
    if (phase === "steps" && last) halt = Math.max(halt, now - last);
    last = now;
  }
  return draw.apply(this, a);
};
// While the graphics process is busy, asking it for one pixel waits.
const stalls = [];
let frames = 0, phase = "load", first = 0, stepping = 0, stepped = -1, still = 0, gone = 0;
// Drawn here and not fetched, so what is timed is how long the component takes to show it.
const flat = Object.assign(document.createElement("canvas"), { width: 1600, height: 900 });
flat.getContext("2d").fillRect(0, 0, 1600, 900);
const img = Object.assign(new Image(), { slot: "still", alt: "", src: flat.toDataURL("image/webp") });
t0 = performance.now();
const e = picture(OPENING, img);
const TO = STEPPED ? 30000 : 12000;
await new Promise((done) => {
  const tick = () => {
    const a = performance.now();
    // The still picture is seen in the frame after the one where it is whole and has a size.
    if (!still && img.complete && img.naturalWidth && img.getBoundingClientRect().height > 1 && getComputedStyle(img).visibility === "visible") requestAnimationFrame(() => (still ||= performance.now() - t0));
    if (still && !gone && (!img.getClientRects().length || +getComputedStyle(img).opacity * +getComputedStyle(img.assignedSlot || img).opacity < 0.01 || getComputedStyle(img).visibility === "hidden")) gone = a - t0;
    probe.clear(probe.COLOR_BUFFER_BIT);
    probe.readPixels(0, 0, 1, 1, probe.RGBA, probe.UNSIGNED_BYTE, px);
    const took = performance.now() - a;
    if (took > 50) stalls.push({ phase, at: a - t0, ms: took });
    if (!first && drew) {
      drew.readPixels(0, 0, 1, 1, drew.RGBA, drew.UNSIGNED_BYTE, px);
      first = performance.now() - t0;
    }
    // What stands still under the still picture is not seen, so the dates go once that has left.
    if (!stepping && first && (gone || !still)) stepping = a + 2000;
    if (phase === "load" && stepping && a > stepping) { phase = "steps"; stepping = a; }
    if (phase === "steps") {
      frames++;
      const step = Math.floor((a - stepping) / 500);
      if (STEPPED && step !== stepped) {
        stepped = step;
        const d = new Date(Date.UTC(2026, 0, 1 + step * 6));
        e.setAttribute("date", d.toISOString().slice(0, 10));
        e.setAttribute("time", ["13:00", "21:30", "02:00", "09:00", "17:00"][step % 5]);
      }
      if (a - stepping > TO) return done();
    }
    if (a - t0 > 90000) return done();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const sum = (list) => Math.round(list.reduce((s, x) => s + x.ms, 0));
const load = stalls.filter((s) => s.phase === "load"), steps = stalls.filter((s) => s.phase === "steps");
return {
  still: Math.round(still) || null,
  first: Math.round(first) || null,
  gone: Math.round(gone) || null,
  loadFrozen: sum(load),
  stepsFrozen: sum(steps),
  worst: Math.round(Math.max(0, ...steps.map((s) => s.ms))),
  halt: Math.round(halt),
  fps: Math.round(frames / (TO / 1000)),
  links,
  stalls: stalls.map((s) => [Math.round(s.at), Math.round(s.ms)]),
};
`;

// The graphics card's time for each frame of a few scenes.
const FRAMES = String.raw`
// The timer has to be turned on in every context that uses it.
const timers = new WeakMap();
const timer = (gl) => {
  if (!timers.has(gl)) timers.set(gl, gl.getExtension("EXT_disjoint_timer_query_webgl2") || gl.getExtension("EXT_disjoint_timer_query"));
  return timers.get(gl);
};
if (!timer(document.createElement("canvas").getContext("webgl2"))) return { error: "Firefox gave no timer" };
let frameNo = 0, passNo = 0, timing = false, draws = 0, linked = 0;
const link = P.linkProgram;
P.linkProgram = function (p) { linked++; return link.call(this, p); };
const open = [], sums = new Map();
const raf = W.requestAnimationFrame.bind(W);
W.requestAnimationFrame = (cb) => raf((t) => { frameNo++; passNo = 0; cb(t); });
// The picture draws itself less sharp when frames come late, which the timing itself makes them do, now
// and then. It is never told how long the card was at work, so both checkouts are timed at one size.
P.clientWaitSync = function () { return this.CONDITION_SATISFIED; };
const passes = new Map();
// Each call is made a dozen times inside one query: one is too short for the timer to tell apart.
for (const name of ["drawArrays", "generateMipmap"]) {
  const real = P[name];
  P[name] = function (...a) {
    draws++;
    const ext = timing && timer(this);
    if (!ext) return real.apply(this, a);
    const q = this.createQuery();
    this.beginQuery(ext.TIME_ELAPSED_EXT, q);
    for (let r = 0; r < 12; r++) real.apply(this, a);
    this.endQuery(ext.TIME_ELAPSED_EXT);
    open.push([this, q, frameNo, passNo++]);
    return undefined;
  };
}
const collect = () => {
  for (let i = open.length - 1; i >= 0; i--) {
    const [g, q, f, n] = open[i];
    if (!g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) continue;
    sums.set(f, (sums.get(f) || 0) + g.getQueryParameter(q, g.QUERY_RESULT) / 1e6 / 12);
    passes.set(n, [...(passes.get(n) || []), g.getQueryParameter(q, g.QUERY_RESULT) / 1e6 / 12]);
    g.deleteQuery(q);
    open.splice(i, 1);
  }
};
const result = {};
for (const name of ["clear day", "sun overhead", "heaped clouds", "rain and gale", "glitter on snow", "blizzard", "summer evening", "marsh at dawn", "west shore at sunset", "camp", "camp at dawn", "northern lights"].filter((n) => SCENES[n])) {
  const e = picture(SCENES[name]);
  // Ready once it has drawn a hundred frames and three seconds without a new program. The number of
  // draws a frame never settles: birds and animals come and go.
  const start = performance.now();
  let since = start, drawn = 0, links = linked;
  while (performance.now() - start < 60000) {
    const before = draws;
    await frame();
    if (linked !== links) { links = linked; since = performance.now(); drawn = 0; }
    else if (draws > before) drawn++;
    if (drawn > 100 && performance.now() - since > 3000) break;
  }
  const time = async (ms) => {
    sums.clear();
    passes.clear();
    timing = true;
    const until = performance.now() + ms;
    while (performance.now() < until) { await frame(); collect(); }
    timing = false;
    for (let i = 0; i < 30 && open.length; i++) { await frame(); collect(); }
    return [...sums.values()].sort((x, y) => x - y);
  };
  const canvas = e.shadowRoot.querySelector("canvas");
  const each = await time(4000);
  const mp = (canvas.width * canvas.height) / 1e6;
  result[name] = each.length ? { perMp: +(each[each.length >> 1] / mp).toFixed(3), ms: +each[each.length >> 1].toFixed(2), size: canvas.width + "x" + canvas.height,
    passes: [...passes].sort((x, y) => x[0] - y[0]).map(([, l]) => +(l.sort((x, y) => x - y)[l.length >> 1] / mp).toFixed(3)) } : null;
  // Zoomed in, at the far shore with the water before it and what that mirrors, against all of the picture right after it.
  if (each.length && e.peek) for (const zoom of ZOOMS) {
    e.peek({ zoom, up: 0.36 });
    await wait(1500);
    const near = await time(2500);
    const parts = [...passes].sort((x, y) => x[0] - y[0]).map(([, l]) => +(l.sort((x, y) => x - y)[l.length >> 1] / mp).toFixed(3));
    e.peek(null);
    await wait(1500);
    const after = await time(1500);
    if (near.length && after.length) (result[name].zoomed ||= {})[zoom] = { perMp: +(near[near.length >> 1] / mp).toFixed(3), plain: +(after[after.length >> 1] / mp).toFixed(3), passes: parts };
  }
  e.remove();
  await wait(500);
}
return result;
`;

const MEASURES = { builds: [`const PROGRAMS = ${JSON.stringify(option("programs", "").split(",").filter(Boolean))};\n${BUILDS}`, 600000], steps: [`const STEPPED = true, OPENING = { ...KIRUNA, date: "2026-01-01", time: "13:00", kp: 5 };\n${STEPS}`, 180000], day: [`const STEPPED = false, OPENING = { ...STOCKHOLM, date: "2026-07-10", time: "13:00", weather: H(0.05, 0, 0.05, { wind: 1 }) };\n${STEPS}`, 120000], frames: [`const ZOOMS = ${JSON.stringify(option("zoom", "").split(",").filter(Boolean).map(Number))};\n${FRAMES}`, 400000] };
const wanted = (name) => (name === "steps" ? ONLY.has("first") || ONLY.has("steps") : name === "day" ? ONLY.has("first") : ONLY.has(name));

/** One measurement, in a Firefox of its own. */
async function measure(url, what, name) {
  const [body, limit] = MEASURES[name];
  process.stdout.write(`  ${what}: ${name}...`);
  const ff = await firefox(url);
  try {
    const result = await ff.run(body, limit);
    process.stdout.write(" done\n");
    return result;
  } finally {
    await ff.close();
  }
}

const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const worse = (now, before) => before != null && now != null && now > before * SLACK + 50;

async function main() {
  checkMachine();
  console.log(`Measuring in headless Firefox at ${WIDTH}x${HEIGHT}.`);
  const here = await serve(ROOT);
  const base = BASE ? await serve(checkOut(BASE)) : null;
  // Each measurement starts a fresh Firefox, the base and this checkout taken in turn.
  const now = {}, before = {};
  for (const name of Object.keys(MEASURES).filter(wanted)) {
    if (base) before[name] = await measure(base, `base (${BASE})`, name);
    now[name] = await measure(here, "this checkout", name);
  }
  const failures = report(now, before);
  if (failures.length) {
    console.log(`\nFAILED:\n${failures.map((f) => `  - ${f}`).join("\n")}`);
    return 1;
  }
  console.log("\nPassed.");
  return 0;
}

function report(now, before) {
  const failures = [];
  if (now.builds) {
    console.log(`\nPrograms built (cold, in ms; warns over ${BUILD_WARN} ms, fails over ${BUILD_MS} ms):`);
    const rows = (list) => list.map((p) => `    ${lpad(p.ms, 6)}  ${pad(p.label, 30)} ${lpad(p.kb, 4)} kB  ${p.scenes.join(", ")}${p.error ? `  ERROR: ${p.error}` : ""}`);
    if (before.builds) console.log(`  base: ${before.builds.length} programs, ${before.builds.reduce((s, p) => s + p.ms, 0)} ms in all, slowest ${Math.max(...before.builds.map((p) => p.ms))} ms\n${rows(before.builds).join("\n")}`);
    console.log(`  this checkout: ${now.builds.length} programs, ${now.builds.reduce((s, p) => s + p.ms, 0)} ms in all, slowest ${Math.max(...now.builds.map((p) => p.ms))} ms\n${rows(now.builds).join("\n")}`);
    for (const p of now.builds) {
      if (p.error) failures.push(`a program (${p.label}) does not build: ${p.error}`);
      else if (p.ms > BUILD_MS) failures.push(`a program (${p.label}, used by ${p.scenes.join(", ")}) takes ${p.ms} ms to build, over the ${BUILD_MS} ms budget; split it into another pass`);
      else if (p.ms > BUILD_WARN) console.log(`  Note: ${p.label} takes ${p.ms} ms, close to the budget. It is the next to split.`);
    }
  }
  for (const [name, title] of [["steps", "A polar noon opening, then the date stepped through a year for 30 s (ms):"], ["day", "A clear day looking south opening, then left alone for 12 s (ms):"]]) if (now[name]) {
    const s = now[name], b = before[name];
    console.log(`\n${title}`);
    console.log(`  ${pad("", 24)}${lpad("this", 8)}${b ? lpad("base", 8) : ""}`);
    const after = name === "steps" ? "while stepping" : "afterwards";
    for (const [key, what] of [["still", "still picture after"], ["first", "live picture after"], ["gone", "still picture gone after"], ["loadFrozen", "frozen while loading"], ["stepsFrozen", `frozen ${after}`], ["worst", "longest freeze"], ["halt", "longest standstill"], ["fps", "frames a second"]]) {
      console.log(`  ${pad(what, 24)}${lpad(s[key] ?? "-", 8)}${b ? lpad(b[key] ?? "-", 8) : ""}`);
    }
    // When each program was begun, and each freeze with its length.
    if (args.includes("--trace")) for (const [who, x] of [["this", s], ["base", b]]) if (x) {
      console.log(`    ${who}: programs ${x.links.map(([at, what]) => `${at} ${what}`).join(", ")}`);
      console.log(`    ${who}: freezes ${x.stalls.map(([at, ms]) => `${at}+${ms}`).join(", ")}`);
    }
    if (s.first == null) failures.push("the picture never appeared");
    if (b) {
      for (const key of ["first", "stepsFrozen", "worst"]) if (worse(s[key], b[key])) failures.push(`${key === "first" ? "the live picture" : key === "worst" ? "the longest freeze" : `the freezes ${after}`} took ${s[key]} ms, against ${b[key]} ms in the base`);
    }
  }
  if (now.frames) {
    console.log("\nGraphics time per frame (ms per megapixel, median):");
    console.log(`  ${pad("", 18)}${lpad("this", 8)}${before.frames ? lpad("base", 8) : ""}   size`);
    if (now.frames.error) failures.push(`frames: ${now.frames.error}`);
    else for (const [name, r] of Object.entries(now.frames)) {
      const b = before.frames?.[name];
      console.log(`  ${pad(name, 18)}${lpad(r?.perMp ?? "-", 8)}${before.frames ? lpad(b?.perMp ?? "-", 8) : ""}   ${r?.size ?? ""}${b && b.size !== r?.size ? ` (base ${b.size}: not comparable)` : ""}`);
      // What each pass costs, in the order they are drawn.
      if (args.includes("--passes")) for (const [who, x] of [["this", r], ["base", b]]) if (x?.passes) console.log(`    ${who}: ${x.passes.join("  ")}`);
      for (const [zoom, z] of Object.entries(r?.zoomed ?? {})) {
        console.log(`    zoomed ${zoom} times ${lpad(z.perMp, 8)}, ${(z.perMp / z.plain).toFixed(2)} of the ${z.plain} right after it`);
        if (args.includes("--passes")) console.log(`      ${z.passes.join("  ")}`);
        if (z.perMp > z.plain * ZOOM_SLACK) failures.push(`${name} costs ${z.perMp} ms per megapixel zoomed ${zoom} times, against ${z.plain} without`);
      }
      if (!r) failures.push(`${name}: no frames were timed`);
      else if (b && r.perMp > b.perMp * SLACK) failures.push(`${name} costs ${r.perMp} ms per megapixel a frame, against ${b.perMp} in the base`);
    }
  }
  return failures;
}

main()
  .then(async (code) => {
    await cleanUp();
    process.exit(code);
  })
  .catch(async (error) => {
    console.error(`\nperf: ${error.message}`);
    await cleanUp();
    process.exit(2);
  });
