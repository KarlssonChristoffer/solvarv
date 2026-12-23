#!/usr/bin/env node
// Films <solvarv-day> in headless Firefox while its date or time runs or is dragged, one picture each
// thirtieth of a second, on a clock of its own so that a slow screenshot does not skip ahead. It is
// for seeing how the picture changes from one moment to the next: what pops in, what jumps, what
// flickers.
//
//   node tools/film.mjs --out <folder>                 every film
//   node tools/film.mjs --out <folder> --only date     the films whose names contain "date"
//   node tools/film.mjs --out <folder> --width 960 --seconds 6
//
// Each film is a folder of numbered JPEGs, a video `<name>.mp4` and a sheet of every sixth picture
// `<name>-sheet.jpg` when ffmpeg is there, and a line of how much each picture differs from the one
// before it. It closes the browser and the server it started.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
const OUT = resolve(option("out", join(tmpdir(), "solvarv-film")));
const ONLY = option("only", "").split(",").filter(Boolean);
const WIDTH = Number(option("width", 960));
const HEIGHT = Number(option("height", 2 * Math.round(WIDTH / 4.2)));
const SECONDS = Number(option("seconds", 0));
const FPS = 30;
// --probe: also writes `<name>-uniforms.json`, what the picture handed its programs for each picture, by name.
const PROBE = args.includes("--probe");
const FIREFOX = process.env.FIREFOX ?? [
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "C:/Program Files (x86)/Mozilla Firefox/firefox.exe",
  "/Applications/Firefox.app/Contents/MacOS/firefox",
].find((p) => existsSync(p)) ?? "firefox";

const STOCKHOLM = { lat: 59.33, lon: 18.07, tz: "Europe/Stockholm" };
const KIRUNA = { lat: 67.85, lon: 20.22, tz: "Europe/Stockholm" };
const QUITO = { lat: -0.18, lon: -78.47, tz: "America/Guayaquil" };
const JONKOPING = { lat: 57.78, lon: 14.16, tz: "Europe/Stockholm" };
// The time played slowly: from `from` minutes after midnight on, `pace` minutes a second.
const clock = (from, pace) => `{ const m = ${from} + t * ${pace}; e.setAttribute("time", String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(Math.floor(m % 60)).padStart(2, "0")); }`;
// The time pulled along by hand from `from` minutes after midnight on `date`, `pace` minutes a second, for four seconds and then back.
const pulled = (date, from, pace) => `{ const m = ${from} + (4 - Math.abs(4 - t)) * ${pace}, on = Math.floor(m / 1440); e.setAttribute("date", new Date(Date.parse("${date}") + on * 864e5).toISOString().slice(0, 10)); e.hold(m - on * 1440, true); }`;
// A clear, cold day with snow on the ground, so the sun is seen.
const CLEAR = { cloud: 0.04, temperature: -4, snow: 0.08, wind: 2 };
/** Each film: where, what it starts at, and what is done to it each picture, as the body of a
 *  function of `e` (the picture), `t` (seconds in) and `day` (a function from a day number to a date). */
const FILMS = {
  // A high sun: the camera steps back as it climbs and comes nearer as it sinks, turns round in good time under a sun that goes by overhead, and
  // goes from the sun to a high moon.
  "high-day": { ...QUITO, date: "2026-12-21", time: "05:40", seconds: 8, weather: { cloud: 0.3, wind: 3 }, each: clock(340, 95) },
  "high-overhead": { ...QUITO, date: "2026-03-20", time: "10:20", seconds: 6, weather: { cloud: 0.2, wind: 3 }, each: clock(620, 40) },
  "high-dusk": { ...QUITO, date: "2026-12-23", time: "17:20", seconds: 6, weather: { cloud: 0.05, wind: 2 }, each: clock(1040, 40) },
  // The camp fire by the inlet, on a still night and in a gale.
  "camp-calm": { ...STOCKHOLM, date: "2026-06-21", time: "02:10", seconds: 3, weather: { cloud: 0.04, wind: 1 }, each: `` },
  "camp-gale": { ...STOCKHOLM, date: "2026-08-12", time: "02:30", seconds: 3, weather: { cloud: 0.3, wind: 14 }, each: `` },
  // As the play button by the date does it: the year in 16 seconds, at noon, with the made-up weather.
  "date-play": { ...STOCKHOLM, date: "2026-03-01", time: "noon", seconds: 6, each: `e.setAttribute("date", day(59 + Math.round(t / 16 * 365)));` },
  // The same through the dark half of the year up north, late in the evening, so the lights show.
  "date-play-night": { ...KIRUNA, date: "2026-09-15", time: "22:00", seconds: 6, each: `e.setAttribute("date", day(257 + Math.round(t / 16 * 365)));` },
  // The date slider dragged quickly back and forth over a month and a half.
  "date-scrub": { ...STOCKHOLM, date: "2026-07-01", time: "15:00", seconds: 5, each: `e.setAttribute("date", day(181 + Math.round(22 * Math.sin(t * 2.6) + 18 * Math.sin(t * 5.3))));` },
  "date-scrub-night": { ...KIRUNA, date: "2026-11-20", time: "23:00", seconds: 5, each: `e.setAttribute("date", day(323 + Math.round(22 * Math.sin(t * 2.6) + 18 * Math.sin(t * 5.3))));` },
  // The play button by the time, as on the site, through a winter night with a storm.
  "time-play": { ...KIRUNA, date: "2026-12-18", time: "13:00", kp: "9", seconds: 15, start: `e.play(14, Infinity);`, each: `` },
  // Winter in Jönköping, where hills stand to the south-west and the south-east: the sun goes down
  // behind them and comes up from behind them, the time playing slowly.
  "hill-sunset": { ...JONKOPING, date: "2026-12-19", time: "14:40", weather: CLEAR, seconds: 10, each: clock(880, 5) },
  "hill-sunrise": { ...JONKOPING, date: "2026-12-19", time: "08:50", weather: CLEAR, seconds: 15, each: clock(530, 5) },
  // Snow in the air and on the ground: how the flakes fall, how the wind takes them, and how the glitter comes and goes.
  "snow-falls": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: { cloud: 0.9, temperature: -4, snow: 0.3, snowfall: 0.8, wind: 3 }, seconds: 3, each: `` },
  "snow-blows": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: { cloud: 1, temperature: -4, snow: 0.3, snowfall: 2.5, wind: 13 }, seconds: 3, each: `` },
  "snow-glitters": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: { cloud: 0.05, temperature: -8, snow: 0.3, wind: 1 }, seconds: 4, each: `` },
  // The time pulled on past midnight into the next day, as the sun's handle on the site does it, and back again:
  // from a day with snowfall to a clear one, and in summer time, when the day on the wall changes an hour before the sun's.
  "midnight-winter": { ...KIRUNA, date: "2026-03-03", time: "22:00", kp: "4", seconds: 8, each: pulled("2026-03-03", 22 * 60, 60) },
  "midnight-summer": { ...STOCKHOLM, date: "2026-08-27", time: "22:00", seconds: 8, each: pulled("2026-08-27", 22 * 60, 60) },
  // A day played round on one date: at midnight the time starts over and the date stays.
  "midnight-round": { ...KIRUNA, date: "2026-03-03", time: "20:00", kp: "4", seconds: 10, start: `e.play(20, 1);`, each: `` },
  // A still summer evening: midges over the shore and down from seeds that drifts by.
  "midges": { ...STOCKHOLM, date: "2026-07-05", time: "20:30", weather: { cloud: 0.2, wind: 1, temperature: 18 }, seconds: 4, each: `` },
  // One press on the arrow by the date: from blue sky to rain, on to broken clouds, and to blue sky again.
  "day-step": { ...KIRUNA, date: "2026-06-25", time: "09:32", seconds: 9, start: `e.hold(9 * 60 + 32);`, each: `e.setAttribute("date", day(175 + Math.min(3, Math.floor((t + 2) / 3))));` },
  // The same by night, with the camera on the moon, three quick presses, and a week at once.
  "day-step-moon": { ...STOCKHOLM, date: "2026-12-22", time: "22:00", kp: "0", seconds: 6, start: `e.hold(22 * 60);`, each: `e.setAttribute("date", day(355 + Math.min(2, Math.floor((t + 2) / 3))));` },
  "day-step-quick": { ...STOCKHOLM, date: "2026-03-10", time: "14:00", seconds: 6, start: `e.hold(14 * 60);`, each: `e.setAttribute("date", day(68 + Math.max(0, Math.min(3, Math.floor((t - 0.5) / 0.4) + 1)) + (t > 3.5 ? 7 : 0)));` },
  // The arrow held down: one day, a moment, and then faster and faster, and let go.
  "day-hold": { ...STOCKHOLM, date: "2026-07-10", time: "14:00", seconds: 6, start: `e.hold(14 * 60);`, each: `e.setAttribute("date", day(190 + (t < 0.5 ? 0 : t < 0.92 ? 1 : 2 + Math.floor((Math.min(t, 3) - 0.92) / 0.1))));` },
  // On and back again: a step in spring, where the night is dark.
  "day-step-back": { ...STOCKHOLM, date: "2026-04-14", time: "11:00", seconds: 6, start: `e.hold(11 * 60);`, each: `e.setAttribute("date", day(103 + (t < 0.5 || t >= 3 ? 0 : 1)));` },
  // The time slider dragged quickly back and forth.
  "time-scrub": { ...STOCKHOLM, date: "2026-08-20", time: "12:00", seconds: 5, each: `{ const m = Math.round(720 + 420 * Math.sin(t * 2.2) + 200 * Math.sin(t * 5.1)); e.setAttribute("time", String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0")); }` },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const cleanups = [];
async function cleanUp() {
  while (cleanups.length) {
    try { await cleanups.pop()(); } catch {}
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => cleanUp().then(() => process.exit(2)));
const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

async function main() {
  mkdirSync(OUT, { recursive: true });
  const { createServer } = await import("vite");
  const at = await port();
  const server = await createServer({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error", clearScreen: false, server: { port: at, strictPort: true, host: "127.0.0.1", hmr: false, watch: null } });
  await server.listen();
  cleanups.push(() => server.close());

  const profile = mkdtempSync(join(tmpdir(), "solvarv-film-ff-"));
  writeFileSync(join(profile, "user.js"), [
    'user_pref("remote.active-protocols", 1);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
  ].join("\n"));
  const debug = await port();
  const child = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(debug), "--width", String(WIDTH), "--height", String(HEIGHT)], { stdio: "ignore", detached: process.platform !== "win32" });
  cleanups.push(async () => {
    kill(child);
    await sleep(800);
    rmSync(profile, { recursive: true, force: true });
  });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(500);
    try {
      ws = await new Promise((ok, no) => {
        const w = new WebSocket(`ws://127.0.0.1:${debug}/session`);
        w.onopen = () => ok(w);
        w.onerror = no;
      });
    } catch {}
  }
  if (!ws) throw new Error(`Firefox did not start (${FIREFOX})`);
  cleanups.push(() => ws.close());
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waits.get(d.id)?.(d);
  };
  const send = (method, params = {}, limit = 60000) => Promise.race([
    new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }),
    sleep(limit).then(() => { throw new Error(`${method} took longer than ${limit / 1000} s`); }),
  ]);
  await send("session.new", { capabilities: {} });
  const context = (await send("browsingContext.getTree", {})).result.contexts[0].context;
  await send("browsingContext.setViewport", { context, viewport: { width: WIDTH, height: HEIGHT } });
  const run = async (body, limit = 90000) => {
    const r = await send("script.evaluate", { expression: `(async () => { await new Promise((r) => { const t = () => window.solvarvReady ? r() : setTimeout(t, 50); t(); }); ${body} })().then(JSON.stringify)`, target: { context }, awaitPromise: true }, limit);
    if (r.result?.type === "exception" || r.error) throw new Error(r.result?.exceptionDetails?.text ?? r.message ?? JSON.stringify(r));
    return JSON.parse(r.result.result.value ?? "null");
  };

  const names = Object.keys(FILMS).filter((n) => !ONLY.length || ONLY.some((o) => n.includes(o)));
  for (const name of names) {
    const f = FILMS[name];
    // A fresh page for each film, so one does not carry on from the last.
    await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${at}/tools/perf.html`, wait: "complete" });
    await run(`
      document.body.style.margin = "0";
      // A frame in which nothing new is drawn keeps the last picture, and is not read as black.
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, o) { return real.call(this, type, String(type).startsWith("webgl") ? { ...o, preserveDrawingBuffer: true } : o); };
      if (${PROBE}) {
        const P = WebGL2RenderingContext.prototype, names = new WeakMap(), find = P.getUniformLocation;
        window.uniforms = {};
        P.getUniformLocation = function (p, name) { const l = find.call(this, p, name); if (l) names.set(l, name); return l; };
        for (const f of ["uniform1f", "uniform2f", "uniform4f"]) {
          const set = P[f];
          P[f] = function (l, ...v) { if (l && names.has(l)) window.uniforms[names.get(l)] = v.map((x) => +x.toFixed(4)).join(" "); return set.call(this, l, ...v); };
        }
      }
      const e = document.createElement("solvarv-day");
      e.style.cssText = "display:block;width:${WIDTH}px;--solvarv-height:${HEIGHT}px;--solvarv-radius:0";
      e.setAttribute("timezone", ${JSON.stringify(f.tz)}); e.setAttribute("lat", ${f.lat}); e.setAttribute("lon", ${f.lon});
      e.setAttribute("date", ${JSON.stringify(f.date)}); e.setAttribute("time", ${JSON.stringify(f.time)});
      ${f.kp === undefined ? "" : `e.setAttribute("kp", ${JSON.stringify(f.kp)});`}
      ${f.weather === undefined ? "" : `e.weather = ${JSON.stringify(f.weather)};`}
      document.body.append(e);
      return true;`);
    // Every program is built, and the moon's ground is painted, before the clock is taken over.
    await sleep(14000);
    await run(`
      // From here on a frame comes only when the film asks for one, a thirtieth of a second on.
      const waiting = new Map();
      let next = 0, now = performance.now();
      window.requestAnimationFrame = (cb) => { waiting.set(++next, cb); return next; };
      window.cancelAnimationFrame = (n) => { waiting.delete(n); };
      window.frameOn = (ms) => {
        now += ms;
        const all = [...waiting.values()];
        waiting.clear();
        for (const cb of all) cb(now);
      };
      const e = document.querySelector("solvarv-day");
      ${f.start ?? ""}
      // A few frames to settle into the clock.
      for (let i = 0; i < 4; i++) window.frameOn(${1000 / FPS});
      return true;`);
    const dir = join(OUT, name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const frames = Math.round((SECONDS || f.seconds) * FPS);
    const probed = [];
    for (let i = 0; i < frames; i++) {
      const data = await run(`
        const e = document.querySelector("solvarv-day");
        const t = ${i / FPS};
        const day = (n) => { const d = new Date(Date.UTC(2026, 0, 1 + ((n % 365) + 365) % 365)); return d.toISOString().slice(0, 10); };
        ${f.each}
        window.frameOn(${1000 / FPS});
        // Read in the same task as it was drawn, before the page shows it and lets it go.
        const picture = e.shadowRoot.querySelector("canvas").toDataURL("image/jpeg", 0.88).split(",")[1];
        return ${PROBE} ? [picture, { ...window.uniforms }] : picture;`);
      writeFileSync(join(dir, `${String(i).padStart(4, "0")}.jpg`), Buffer.from(PROBE ? data[0] : data, "base64"));
      if (PROBE) probed.push(data[1]);
    }
    console.log(`${name}: ${frames} pictures in ${dir}`);
    if (PROBE) writeFileSync(join(OUT, `${name}-uniforms.json`), JSON.stringify(probed));
    if (hasFfmpeg) {
      const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: ["ignore", "ignore", "inherit"] });
      ff("-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", join(OUT, `${name}.mp4`));
      const rows = Math.ceil(frames / 6 / 5);
      ff("-i", join(dir, "%04d.jpg"), "-vf", `select=not(mod(n\\,6)),scale=384:-1,tile=5x${rows}`, "-frames:v", "1", "-q:v", "4", join(OUT, `${name}-sheet.jpg`));
      // How much each picture differs from the one before, on a 0 to 255 scale.
      const log = execFileSync("ffmpeg", ["-v", "error", "-i", join(dir, "%04d.jpg"), "-vf", "scale=240:-1,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"], { encoding: "utf8" });
      const d = [...log.matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
      const mean = d.reduce((a, b) => a + b, 0) / d.length;
      // A jump is a picture that differs from the last much more than its neighbours do.
      const jumps = d.filter((v, i) => i > 1 && i < d.length - 2 && v > 1 && v > 2.2 * ((d[i - 2] + d[i - 1] + d[i + 1] + d[i + 2]) / 4)).length;
      const jerk = d.slice(1).reduce((a, v, i) => a + Math.abs(v - d[i]), 0) / (d.length - 1);
      writeFileSync(join(OUT, `${name}-diff.txt`), d.map((v) => v.toFixed(2)).join(" ") + "\n");
      console.log(`  change a frame ${mean.toFixed(2)}, unsteadiness ${jerk.toFixed(2)}, jumps ${jumps}`);
    }
  }
}

main().then(cleanUp, async (error) => {
  console.error(error);
  await cleanUp();
  process.exit(2);
}).then(() => process.exit(0));
