#!/usr/bin/env node
// Takes pictures of <solvarv-day> in headless Firefox, at many times, dates and kinds of weather, so
// that its look can be checked all the way round the turn, and puts them together on one sheet.
//
//   node tools/shots.mjs --out <folder>              every scene
//   node tools/shots.mjs --out <folder> --only a,b   the scenes whose names contain a or b
//   node tools/shots.mjs --out <folder> --width 1600 --height 1200
//   node tools/shots.mjs --out <folder> --ceiling 0.7   the sun no higher than this in every picture, as on a phone
//   node tools/shots.mjs --out <folder> --still      without motion, for a slow or busy computer: each picture is
//                                                    drawn at once, sharp and at its own time (Chrome only)
//
//   node tools/shots.mjs --out <folder> --only a --sway -1,0,1
//                                                    each scene with the eye moved to these places by the pointer, -1 is far
//                                                    left and 1 far right, while everything else stands still. What should not
//                                                    slide, or slides by another amount than what lies beside it, shows.
//                                                    --lift -1,0,1 does the same up and down.
//                                                    --point -1,0,1 moves a real pointer there and holds nothing, so what the
//                                                    page itself places by the eye, such as the animals, moves too.
//   node tools/shots.mjs --out <folder> --only a --clock 1800000000,0.25,24
//                                                    each scene 24 times, a quarter of a second apart on the clock that the
//                                                    animals go by, from that second on: how a bird flies shows.
//
// Where there is no Firefox, set CHROME to the path of Chrome and it is used instead. Chrome builds the
// shaders another way than Firefox, so its pictures say how it looks, not how long it takes.
//
// It writes one PNG for each scene and `sheet.png` with all of them, and closes the browser and the
// server it started.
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
const OUT = resolve(option("out", join(tmpdir(), "solvarv-shots")));
const ONLY = option("only", "").split(",").filter(Boolean);
const WIDTH = Number(option("width", 1400));
const HEIGHT = Number(option("height", Math.round(WIDTH / 2.1)));
const COLUMNS = Number(option("columns", 3));
const FIREFOX = process.env.FIREFOX ?? [
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "C:/Program Files (x86)/Mozilla Firefox/firefox.exe",
  "/Applications/Firefox.app/Contents/MacOS/firefox",
].find((p) => existsSync(p)) ?? "firefox";
const CHROME = process.env.CHROME ?? "";
const STILL = args.includes("--still");

const STOCKHOLM = { lat: 59.33, lon: 18.07, tz: "Europe/Stockholm" };
const KIRUNA = { lat: 67.85, lon: 20.22, tz: "Europe/Stockholm" };
const QUITO = { lat: -0.18, lon: -78.47, tz: "America/Guayaquil", ceiling: 0.86 };
const CLEAR = [0.05, 0, 0.05, { wind: 1 }];
/** name: where, when, the weather as low, middle and high cloud and the rest, and the storm. */
const SCENES = {
  // A high sun: the camera tilts up, and the sun stands as high as it does out of doors.
  "high quito early": { ...QUITO, date: "2026-12-21", time: "08:00", weather: CLEAR },
  "high quito morning": { ...QUITO, date: "2026-12-21", time: "10:39", weather: CLEAR },
  "high quito june": { ...QUITO, date: "2026-06-19", time: "09:41", weather: [0.3, 0.2, 0.3, { wind: 4 }] },
  "high quito noon": { ...QUITO, date: "2026-12-21", time: "12:12", weather: [0.4, 0.1, 0.2, { wind: 5 }] },
  "high quito overhead": { ...QUITO, date: "2026-03-20", time: "12:20", weather: [0.3, 0.1, 0.3, { wind: 3 }] },
  "high stockholm summer": { ...STOCKHOLM, ceiling: 0.86, date: "2026-06-21", time: "13:00", weather: [0.3, 0.1, 0.3, { wind: 3 }] },
  // Looking round from there: down to the water, and up as far as it goes.
  "high quito down": { ...QUITO, date: "2026-12-21", time: "12:12", weather: [0.4, 0.1, 0.2, { wind: 5 }], peek: { up: 0.5 } },
  "high quito down 3": { ...QUITO, date: "2026-12-21", time: "12:12", weather: [0.4, 0.1, 0.2, { wind: 5 }], peek: { up: 0.4, zoom: 3 } },
  "high quito up": { ...QUITO, date: "2026-12-21", time: "07:30", weather: [0.4, 0.1, 0.2, { wind: 5 }], peek: { up: 1.6 } },
  "high quito covered": { ...QUITO, date: "2026-12-21", time: "12:12", weather: [1, 0.6, 0.3, { wind: 3 }] },
  "high quito rain": { ...QUITO, date: "2026-12-21", time: "13:30", weather: [0.8, 0.6, 0.3, { wind: 5, rain: 3 }] },
  "high quito moon": { ...QUITO, date: "2026-12-23", time: "22:40", weather: CLEAR },
  // The shore at one's feet to the west-south-west.
  "brink kiruna summer": { ...KIRUNA, date: "2027-06-22", time: "17:10", weather: CLEAR },
  "brink stockholm september": { ...STOCKHOLM, date: "2026-09-20", time: "18:10", weather: [0.3, 0.2, 0.3, { wind: 3 }] },
  "brink stockholm october": { ...STOCKHOLM, date: "2026-10-12", time: "16:10", weather: [0.2, 0.1, 0.3, { wind: 5 }] },
  "brink stockholm february": { ...STOCKHOLM, date: "2027-02-20", time: "16:20", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }] },
  "brink stockholm grey": { ...STOCKHOLM, date: "2027-07-10", time: "16:30", weather: [1, 0.6, 0.3, { wind: 4, rain: 0.5 }] },
  "brink stockholm dusk": { ...STOCKHOLM, date: "2026-08-24", time: "21:00", weather: [0.2, 0.2, 0.3, { wind: 1 }] },
  // The same shore looked down at, with the rock nearest one and the bank beside it whole in the picture.
  "ledge summer": { ...KIRUNA, date: "2027-06-22", time: "17:10", weather: [0.3, 0.2, 0.3, { wind: 2 }], peek: { turn: 0.745, zoom: 1 } },
  "ledge close": { ...KIRUNA, date: "2027-06-22", time: "17:10", weather: [0.3, 0.2, 0.3, { wind: 2 }], peek: { turn: 0.775, up: 0.05, zoom: 2.2 } },
  "ledge bank": { ...KIRUNA, date: "2027-06-22", time: "17:10", weather: [0.3, 0.2, 0.3, { wind: 2 }], peek: { turn: 0.82, up: 0.05, zoom: 2.2 } },
  "ledge october": { ...STOCKHOLM, date: "2026-10-12", time: "16:10", weather: [0.2, 0.1, 0.3, { wind: 5 }], peek: { turn: 0.745, zoom: 1 } },
  "ledge snow": { ...STOCKHOLM, date: "2027-02-20", time: "16:20", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }], peek: { turn: 0.745, zoom: 1 } },
  "ledge bank snow": { ...STOCKHOLM, date: "2027-02-20", time: "16:20", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }], peek: { turn: 0.8, up: 0.05, zoom: 2.2 } },
  "ledge grey": { ...STOCKHOLM, date: "2027-07-10", time: "16:30", weather: [1, 0.6, 0.3, { wind: 4, rain: 0.5 }], peek: { turn: 0.745, zoom: 1 } },
  "ledge moon": { ...STOCKHOLM, date: "2026-10-25", time: "23:20", kp: 0, weather: [0.05, 0, 0.05, { wind: 1 }], peek: { turn: 0.745, zoom: 1 } },
  // The frozen lake to the south.
  "frost stockholm noon": { ...STOCKHOLM, date: "2027-02-10", time: "12:00", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }] },
  "frost kiruna noon": { ...KIRUNA, date: "2027-01-28", time: "12:00", weather: [0.1, 0.1, 0.2, { wind: 2, snow: 0.6 }] },
  "frost stockholm afternoon": { ...STOCKHOLM, date: "2027-01-25", time: "14:50", weather: [0.2, 0, 0.2, { wind: 2, snow: 0.3 }] },
  "frost stockholm moon": { ...STOCKHOLM, date: "2027-01-22", time: "23:30", weather: CLEAR },
  // The marsh to the east.
  "fen kiruna morning": { ...KIRUNA, date: "2027-06-22", time: "06:20", weather: CLEAR },
  "fen stockholm sunrise": { ...STOCKHOLM, date: "2027-04-14", time: "06:25", weather: [0.2, 0.2, 0.3, { wind: 1 }] },
  "fen stockholm september": { ...STOCKHOLM, date: "2026-09-24", time: "07:20", weather: [0.2, 0.1, 0.3, { wind: 2 }] },
  "fen stockholm february": { ...STOCKHOLM, date: "2027-02-24", time: "07:40", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }] },
  "fen stockholm moon": { ...STOCKHOLM, date: "2026-09-26", time: "20:30", weather: CLEAR },
  // The lake and its shores.
  "water kiruna evening": { ...KIRUNA, date: "2027-06-22", time: "19:31", weather: [0.85, 0.7, 0.4, { wind: 7 }] },
  "water kiruna glints": { ...KIRUNA, date: "2027-06-22", time: "19:31", weather: [0.45, 0.4, 0.4, { wind: 6 }] },
  "water calm sunset": { ...STOCKHOLM, date: "2026-07-10", time: "21:20", weather: [0.05, 0, 0.1, { wind: 0.5 }] },
  "water noon breeze": { ...STOCKHOLM, date: "2026-06-21", time: "13:00", weather: [0.2, 0, 0.1, { wind: 5 }] },
  "water calm morning": { ...STOCKHOLM, date: "2026-08-10", time: "06:40", weather: [0.05, 0, 0.1, { wind: 0.5 }] },
  "water gale": { ...STOCKHOLM, date: "2026-10-05", time: "14:00", weather: [0.7, 0.4, 0.2, { wind: 17 }] },
  "water rain": { ...STOCKHOLM, date: "2026-07-08", time: "16:00", weather: [0.95, 0.8, 0.4, { rain: 3, wind: 4 }] },
  "water moon": { ...STOCKHOLM, date: "2026-10-26", time: "22:30", kp: 0, weather: [0.05, 0, 0.1, { wind: 2 }] },
  "water moon calm": { ...STOCKHOLM, date: "2026-08-28", time: "23:30", kp: 0, weather: [0.05, 0, 0, { wind: 0.3 }] },
  "water aurora": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: [0.03, 0, 0, { wind: 1 }] },
  "water autumn sunset": { ...STOCKHOLM, date: "2026-10-08", time: "17:20", weather: [0.2, 0.1, 0.3, { wind: 3 }] },
  "water ice": { ...STOCKHOLM, date: "2027-01-20", time: "12:00", weather: [0.1, 0, 0.1, { wind: 3, snow: 0.4 }] },
  "water shore morning": { ...KIRUNA, date: "2026-07-01", time: "05:30", weather: [0.05, 0, 0.1, { wind: 6 }] },
  "water shore calm": { ...KIRUNA, date: "2026-07-01", time: "20:30", weather: [0.05, 0, 0.1, { wind: 0.3 }] },
  "water shore snow": { ...KIRUNA, date: "2027-04-28", time: "19:30", weather: [0.1, 0, 0.1, { wind: 2, snow: 0.5 }] },
  "water shore ice": { ...KIRUNA, date: "2027-02-26", time: "16:50", weather: [0.1, 0, 0.1, { wind: 2, snow: 0.5 }] },
  "water fog": { ...STOCKHOLM, date: "2026-10-12", time: "08:40", weather: [0.9, 0.2, 0.1, { wind: 1, visibility: 1500, code: 45 }] },
  // The light of the sun and the moon in and round the clouds.
  "cloud december noon": { ...STOCKHOLM, date: "2026-12-22", time: "12:17", weather: [0.95, 0.6, 0.3, { wind: 3 }] },
  "cloud december noon thin": { ...STOCKHOLM, date: "2026-12-22", time: "12:17", weather: [0.1, 0.9, 0.8, { wind: 3 }] },
  "cloud moon overcast": { ...STOCKHOLM, date: "2026-12-22", time: "18:04", kp: 0, weather: [0.95, 0.6, 0.3, { wind: 3 }] },
  "cloud moon broken": { ...STOCKHOLM, date: "2026-12-22", time: "18:04", kp: 0, weather: [0.5, 0.2, 0.2, { wind: 3 }] },
  "cloud moon veil": { ...STOCKHOLM, date: "2026-12-22", time: "18:04", kp: 0, weather: [0.05, 0.5, 0.6, { wind: 3 }] },
  "cloud sunset broken": { ...STOCKHOLM, date: "2026-09-22", time: "18:30", weather: [0.5, 0.3, 0.3, { wind: 3 }] },
  "cloud summer overcast": { ...STOCKHOLM, date: "2026-07-08", time: "15:00", weather: [1, 0.7, 0.3, { wind: 3 }] },
  "cloud august evening": { ...STOCKHOLM, date: "2026-08-22", time: "19:22", weather: [0.25, 0.1, 0.6, { wind: 3 }] },
  "cloud august overcast": { ...STOCKHOLM, date: "2026-08-22", time: "19:22", weather: [0.9, 0.5, 0.5, { wind: 3 }] },
  "cloud day overcast": { ...STOCKHOLM, date: "2026-12-22", time: "10:20", weather: [1, 0, 0, { wind: 3 }] },
  "cloud moon fog": { ...KIRUNA, date: "2026-12-22", time: "18:29", kp: 0, weather: [0.85, 0.5, 0.3, { wind: 2, visibility: 3000 }] },
  "cloud moon nearly whole": { ...STOCKHOLM, date: "2026-12-22", time: "18:29", kp: 0, weather: [0.72, 0.4, 0.3, { wind: 2, visibility: 3000 }] },
  "cloud rainbow": { ...STOCKHOLM, date: "2026-07-08", time: "19:30", weather: [0.5, 0.2, 0.1, { rain: 1.5, wind: 4, code: 80 }] },
  "cloud thunderhead": { ...STOCKHOLM, date: "2026-07-10", time: "12:50", weather: [0.5, 0.3, 0.2, { rain: 1, code: 95, cape: 1500 }] },
  // The camp by the inlet, which one sees looking to the north-north-east.
  // The sun on its way in behind the wall in the north, under a sky with some of every cloud.
  "wall before": { ...KIRUNA, date: "2026-06-24", time: "00:51", weather: [0.22, 0.45, 0.2, { wind: 2 }] },
  "wall half": { ...KIRUNA, date: "2026-06-24", time: "01:04", weather: [0.22, 0.45, 0.2, { wind: 2 }] },
  "wall behind": { ...KIRUNA, date: "2026-06-24", time: "01:35", weather: [0.22, 0.45, 0.2, { wind: 2 }] },
  "wall open sky": { ...KIRUNA, date: "2026-06-24", time: "01:20", weather: CLEAR },
  // The fjäll in the east of the far north, with the valley that the sun comes up in.
  "east sketch": { ...KIRUNA, date: "2026-06-24", time: "05:20", weather: [0.3, 0.4, 0.2, { wind: 2 }] },
  "east valley": { ...KIRUNA, date: "2026-09-21", time: "06:35", weather: [0.12, 0.2, 0.3, { wind: 1 }] },
  "east autumn": { ...KIRUNA, date: "2026-09-14", time: "07:20", weather: CLEAR },
  "east winter": { ...KIRUNA, date: "2027-03-12", time: "07:10", weather: [0.1, 0, 0.3, { wind: 1, snow: 0.6 }] },
  // The same moment under a full moon, on a calm night and in stronger storms.
  "lights calm": { ...KIRUNA, date: "2026-12-23", time: "16:02", kp: 1.67, weather: [0.05, 0, 0, { wind: 2, snow: 0.5 }] },
  "lights active": { ...KIRUNA, date: "2026-12-23", time: "16:02", kp: 4, weather: [0.05, 0, 0, { wind: 2, snow: 0.5 }] },
  "lights strong": { ...KIRUNA, date: "2026-12-23", time: "16:02", kp: 7, weather: [0.05, 0, 0, { wind: 2, snow: 0.5 }] },
  "camp dark snow": { ...STOCKHOLM, date: "2027-01-08", time: "01:16", kp: 0, weather: [0.9, 0.5, 0.3, { wind: 2, snow: 0.3 }] },
  "camp aurora snow": { ...STOCKHOLM, date: "2026-12-10", time: "22:30", kp: 8, weather: [0.03, 0, 0, { wind: 1, snow: 0.4 }] },
  "camp aurora autumn": { ...STOCKHOLM, date: "2026-10-08", time: "23:00", kp: 7, weather: [0.03, 0, 0, { wind: 2, snow: 0 }] },
  "camp bare december": { ...STOCKHOLM, date: "2026-12-21", time: "22:30", kp: 7, weather: [0.03, 0, 3, { wind: 2, snow: 0 }] },
  "camp aurora low": { ...STOCKHOLM, date: "2026-09-08", time: "23:30", kp: 8, weather: [0.03, 0, 0, { wind: 2, snow: 0 }] },
  "camp summer night": { ...STOCKHOLM, date: "2026-06-21", time: "02:10", kp: 0, weather: CLEAR },
  "camp august night": { ...STOCKHOLM, date: "2026-08-12", time: "02:30", kp: 0, weather: CLEAR },
  "camp sunrise": { ...STOCKHOLM, date: "2026-06-21", time: "03:35", weather: CLEAR },
  "camp midnight sun": { ...KIRUNA, date: "2026-06-21", time: "02:20", weather: CLEAR },
  "camp rain": { ...STOCKHOLM, date: "2026-08-12", time: "02:30", kp: 0, weather: [0.9, 0.6, 0.3, { rain: 2, wind: 9, code: 63 }] },
  // The mountains and the waterfall in the north, mirrored in the lake, in the lights that change them.
  "grand aurora kiruna autumn": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: [0.03, 0, 0, { wind: 1 }] },
  "grand aurora kiruna winter": { ...KIRUNA, date: "2026-12-10", time: "23:30", kp: 6, weather: [0.03, 0, 0, { wind: 1, snow: 0.5 }] },
  "grand aurora stockholm autumn": { ...STOCKHOLM, date: "2026-10-08", time: "23:20", kp: 7, weather: [0.03, 0, 0, { wind: 1, snow: 0 }] },
  "grand aurora stockholm winter": { ...STOCKHOLM, date: "2026-12-10", time: "23:20", kp: 8, weather: [0.03, 0, 0, { wind: 1, snow: 0.4 }] },
  "grand moon": { ...KIRUNA, date: "2026-08-28", time: "00:40", kp: 0, weather: CLEAR },
  "grand moon winter": { ...KIRUNA, date: "2026-12-24", time: "01:30", kp: 0, weather: [0.03, 0, 0, { wind: 1, snow: 0.5 }] },
  "grand summer night": { ...STOCKHOLM, date: "2026-06-21", time: "00:50", kp: 0, weather: CLEAR },
  "grand midnight sun": { ...KIRUNA, date: "2026-06-21", time: "00:40", weather: CLEAR },
  "grand midnight sun later": { ...KIRUNA, date: "2026-06-21", time: "02:30", weather: CLEAR },
  "grand august dusk": { ...KIRUNA, date: "2026-08-08", time: "23:20", kp: 0, weather: CLEAR },
  "grand overcast night": { ...STOCKHOLM, date: "2026-10-12", time: "23:30", kp: 0, weather: [1, 0.6, 0.3, { wind: 3 }] },
  // Behind the wall: the moon as it comes out in the evening, and the first sun of midsummer further south.
  "wall moon": { ...KIRUNA, date: "2026-10-30", time: "17:30", weather: CLEAR },
  "wall sun 65": { ...KIRUNA, lat: 65, date: "2026-06-21", time: "02:30", weather: CLEAR },
  "wall sun 64": { ...KIRUNA, lat: 63.8, date: "2026-06-21", time: "02:50", weather: CLEAR },
  "grand oslo june": { lat: 61, lon: 10, tz: "Europe/Oslo", date: "2026-06-21", time: "00:50", kp: 0, weather: CLEAR },
  // The way out to the south: the gap in the wood, the ridges behind it and the one mountain.
  "out summer noon": { ...STOCKHOLM, date: "2026-07-08", time: "13:00", weather: CLEAR },
  "out summer hazy": { ...STOCKHOLM, date: "2026-07-08", time: "14:00", weather: [0.35, 0.1, 0.1, { wind: 3 }] },
  "out december noon": { ...STOCKHOLM, date: "2026-12-22", time: "11:45", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "out december sunset": { ...STOCKHOLM, date: "2026-12-22", time: "14:35", weather: [0.1, 0, 0.2, { wind: 1, snow: 0 }] },
  "out kiruna november": { ...KIRUNA, date: "2026-11-28", time: "11:30", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "out october": { ...STOCKHOLM, date: "2026-10-12", time: "12:40", weather: [0.15, 0, 0.1, { wind: 1 }] },
  "out moon": { ...STOCKHOLM, date: "2026-10-25", time: "23:20", kp: 0, weather: [0.05, 0, 0.05, { wind: 1 }] },
  // Other latitudes.
  "world singapore night": { lat: 1.29, lon: 103.85, tz: "Asia/Singapore", date: "2026-06-21", time: "12:40", weather: CLEAR },
  "world sydney noon": { lat: -33.87, lon: 151.21, tz: "Australia/Sydney", date: "2026-06-21", time: "12:00", weather: CLEAR },
  "world cape june": { lat: -45, lon: 170.5, tz: "Pacific/Auckland", date: "2026-06-21", time: "12:20", weather: CLEAR },
  "world ushuaia december": { lat: -54.8, lon: -68.3, tz: "America/Argentina/Ushuaia", date: "2026-12-21", time: "12:30", weather: CLEAR },
  "world rome june": { lat: 41.9, lon: 12.5, tz: "Europe/Rome", date: "2026-06-21", time: "13:10", weather: CLEAR },
  // The bare islets out on the lake to the south.
  "isles summer noon": { ...STOCKHOLM, date: "2026-07-08", time: "12:00", weather: CLEAR },
  "isles summer morning": { ...STOCKHOLM, date: "2026-07-08", time: "10:00", weather: CLEAR },
  "isles summer afternoon": { ...STOCKHOLM, date: "2026-07-08", time: "14:20", weather: [0.25, 0, 0.1, { wind: 5 }] },
  "isles october sunset": { ...STOCKHOLM, date: "2026-10-25", time: "15:50", weather: [0.1, 0.1, 0.3, { wind: 2 }] },
  "isles october morning": { ...STOCKHOLM, date: "2026-10-25", time: "08:00", weather: CLEAR },
  "isles october noon": { ...STOCKHOLM, date: "2026-10-12", time: "11:30", weather: CLEAR },
  "isles fog": { ...STOCKHOLM, date: "2026-10-12", time: "11:00", weather: [0.3, 0, 0.1, { wind: 1, visibility: 1500 }] },
  "isles rain": { ...STOCKHOLM, date: "2026-08-10", time: "13:00", weather: [0.9, 0.6, 0.3, { rain: 2, wind: 8, code: 63 }] },
  "isles snow day": { ...STOCKHOLM, date: "2026-12-22", time: "12:40", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "isles snow march": { ...STOCKHOLM, date: "2026-02-25", time: "13:00", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "isles snow sunset": { ...STOCKHOLM, date: "2026-12-22", time: "14:35", weather: [0.05, 0, 0.2, { wind: 1, snow: 0.3 }] },
  "isles moon": { ...STOCKHOLM, date: "2026-10-25", time: "23:20", kp: 0, weather: [0.05, 0, 0.05, { wind: 1 }] },
  "isles moon snow": { ...STOCKHOLM, date: "2026-12-24", time: "00:10", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "isles kiruna november": { ...KIRUNA, date: "2026-11-28", time: "11:15", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "isles kiruna january": { ...KIRUNA, date: "2027-01-14", time: "12:20", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.4 }] },
  // The insects in the air of a summer evening, against a low sun.
  "midges evening": { ...STOCKHOLM, date: "2026-07-05", time: "20:30", weather: [0, 0.3, 0.2, { wind: 1 }] },
  "midges morning": { ...STOCKHOLM, date: "2026-07-05", time: "04:50", weather: CLEAR },
  "midges late": { ...STOCKHOLM, date: "2026-07-05", time: "21:40", weather: CLEAR },
  "winter noon": { ...STOCKHOLM, date: "2026-12-19", time: "noon", weather: CLEAR },
  "winter sunrise": { ...STOCKHOLM, date: "2026-12-19", time: "08:50", weather: CLEAR },
  "winter sunset": { ...STOCKHOLM, date: "2026-12-19", time: "14:40", weather: [0.2, 0.1, 0.3, { wind: 3 }] },
  "midsummer 00": { ...STOCKHOLM, date: "2026-06-21", time: "00:00", weather: CLEAR },
  "midsummer 03 sunrise": { ...STOCKHOLM, date: "2026-06-21", time: "03:45", weather: CLEAR },
  "midsummer 06": { ...STOCKHOLM, date: "2026-06-21", time: "06:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "midsummer 09": { ...STOCKHOLM, date: "2026-06-21", time: "09:00", weather: [0.3, 0, 0.1, { wind: 4 }] },
  "midsummer 13": { ...STOCKHOLM, date: "2026-06-21", time: "13:00", weather: CLEAR },
  "midsummer 17": { ...STOCKHOLM, date: "2026-06-21", time: "17:00", weather: [0.25, 0.1, 0.1, { wind: 3 }] },
  "midsummer 21 sunset": { ...STOCKHOLM, date: "2026-06-21", time: "21:55", weather: CLEAR },
  "equinox evening": { ...STOCKHOLM, date: "2026-09-22", time: "18:40", weather: [0.1, 0.2, 0.3, { wind: 2 }] },
  "autumn morning": { ...STOCKHOLM, date: "2026-10-12", time: "08:30", weather: [0.2, 0, 0.1, { wind: 1 }] },
  "mackerel east": { ...STOCKHOLM, date: "2026-06-21", time: "07:30", weather: [0.2, 0.5, 0.2, { wind: 9 }] },
  "mackerel west": { ...STOCKHOLM, date: "2026-06-21", time: "19:00", weather: [0.2, 0.5, 0.2, { wind: 9 }] },
  "storm": { ...STOCKHOLM, date: "2026-07-10", time: "15:00", weather: [0.5, 0.3, 0.2, { rain: 3, code: 95, cape: 1500 }] },
  "rain and gale": { ...STOCKHOLM, date: "2026-08-10", time: "11:00", weather: [0.9, 0.6, 0.3, { rain: 3, wind: 14, code: 63 }] },
  "aurora night": { ...KIRUNA, date: "2026-12-26", time: "22:00", kp: 7, weather: [0.03, 0, 0, { wind: 1 }] },
  "aurora north midnight": { ...KIRUNA, date: "2026-03-05", time: "00:30", kp: 6, weather: [0.03, 0, 0, { wind: 1 }] },
  "winter before dawn": { ...STOCKHOLM, date: "2026-12-19", time: "06:58", kp: 0, weather: CLEAR },
  "snow before dawn": { ...STOCKHOLM, date: "2026-12-19", time: "06:58", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "snow morning point": { ...STOCKHOLM, date: "2026-12-19", time: "10:00", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "snow moonlit point": { ...STOCKHOLM, date: "2026-12-24", time: "07:20", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "snow sun behind point": { ...STOCKHOLM, date: "2026-02-20", time: "08:10", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "snow sun past point": { ...STOCKHOLM, date: "2026-02-20", time: "09:10", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "snow moon behind point": { ...STOCKHOLM, date: "2026-12-26", time: "19:30", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "mist sun behind point": { ...STOCKHOLM, date: "2026-10-12", time: "08:25", weather: [0.1, 0, 0.1, { wind: 1 }] },
  "fog sun behind point": { ...STOCKHOLM, date: "2026-10-12", time: "08:40", weather: [0.1, 0, 0.1, { wind: 1, visibility: 1500 }] },
  "snowfall sun behind point": { ...STOCKHOLM, date: "2026-02-20", time: "08:30", weather: [0.15, 0, 0.1, { wind: 2, snow: 0.3, snowfall: 0.5 }] },
  "flakes glitter noon": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "flakes glitter march": { ...STOCKHOLM, date: "2026-02-25", time: "12:00", weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "flakes glitter moon": { ...STOCKHOLM, date: "2026-12-24", time: "23:40", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "flakes light": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: [0.5, 0.2, 0.1, { wind: 1, snow: 0.3, snowfall: 0.15 }] },
  "flakes steady": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: [0.9, 0.6, 0.3, { wind: 3, snow: 0.3, snowfall: 0.8 }] },
  "flakes blizzard": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: [1, 0.8, 0.5, { wind: 13, snow: 0.3, snowfall: 2.5 }] },
  "flakes night": { ...STOCKHOLM, date: "2026-12-21", time: "19:00", kp: 0, weather: [0.8, 0.4, 0.2, { wind: 3, snow: 0.3, snowfall: 0.8 }] },
  "north summer night": { ...STOCKHOLM, date: "2026-06-21", time: "00:50", kp: 0, weather: CLEAR },
  "sweep 00 18.40": { ...STOCKHOLM, date: "2026-06-10", time: "18:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 01 19.20": { ...STOCKHOLM, date: "2026-06-10", time: "19:20", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 02 20.00": { ...STOCKHOLM, date: "2026-06-10", time: "20:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 03 20.40": { ...STOCKHOLM, date: "2026-06-10", time: "20:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 04 21.20": { ...STOCKHOLM, date: "2026-06-10", time: "21:20", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 05 22.00": { ...STOCKHOLM, date: "2026-06-10", time: "22:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 06 22.40": { ...STOCKHOLM, date: "2026-06-10", time: "22:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 07 23.20": { ...STOCKHOLM, date: "2026-06-10", time: "23:20", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 08 00.00": { ...STOCKHOLM, date: "2026-06-10", time: "00:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 09 00.40": { ...STOCKHOLM, date: "2026-06-10", time: "00:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 10 01.20": { ...STOCKHOLM, date: "2026-06-10", time: "01:20", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 11 02.00": { ...STOCKHOLM, date: "2026-06-10", time: "02:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 12 02.40": { ...STOCKHOLM, date: "2026-06-10", time: "02:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 13 03.20": { ...STOCKHOLM, date: "2026-06-10", time: "03:20", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 14 04.00": { ...STOCKHOLM, date: "2026-06-10", time: "04:00", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "sweep 15 04.40": { ...STOCKHOLM, date: "2026-06-10", time: "04:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "north june evening": { ...STOCKHOLM, date: "2026-06-10", time: "20:40", weather: [0.15, 0, 0.2, { wind: 2 }] },
  "north june sunset": { ...STOCKHOLM, date: "2026-06-21", time: "21:50", weather: CLEAR },
  "north midnight sun": { ...KIRUNA, date: "2026-06-21", time: "00:40", weather: CLEAR },
  "north midnight sun mist": { ...KIRUNA, date: "2026-06-21", time: "23:30", weather: [0.05, 0, 0.05, { wind: 1, visibility: 2500 }] },
  "north snow night": { ...STOCKHOLM, date: "2026-12-24", time: "00:30", kp: 0, weather: [0.05, 0, 0.05, { wind: 1, snow: 0.3 }] },
  "north autumn dusk": { ...STOCKHOLM, date: "2026-10-12", time: "23:30", kp: 0, weather: CLEAR },
  "winter morning point": { ...STOCKHOLM, date: "2026-12-19", time: "10:00", weather: CLEAR },
  "may morning point": { ...STOCKHOLM, date: "2026-05-31", time: "09:08", weather: [0.5, 0.2, 0.1, { wind: 1 }] },
  "summer night point": { ...STOCKHOLM, date: "2026-08-20", time: "04:10", kp: 0, weather: CLEAR },
  "moonlit night": { ...STOCKHOLM, date: "2026-12-24", time: "21:00", kp: 0, weather: CLEAR },
  "heaps few": { ...STOCKHOLM, date: "2026-07-08", time: "15:00", weather: [0.25, 0, 0.05, { wind: 3 }] },
  "heaps half": { ...STOCKHOLM, date: "2026-07-08", time: "15:00", weather: [0.5, 0, 0.2, { wind: 3 }] },
  "heaps many": { ...STOCKHOLM, date: "2026-07-08", time: "15:00", weather: [0.75, 0, 0.1, { wind: 3 }] },
  "high streaks": { ...STOCKHOLM, date: "2026-07-08", time: "15:00", weather: [0.03, 0, 0.6, { wind: 3 }] },
  "tropics noon": { lat: 1.29, lon: 103.85, tz: "Asia/Singapore", date: "2026-06-21", time: "13:00", weather: [0.3, 0, 0.1, { wind: 2 }] },
  // The moon and the sun themselves, and how they show through clouds.
  "moon broken cloud": { ...STOCKHOLM, date: "2026-12-24", time: "21:00", kp: 0, weather: [0.45, 0.1, 0.2, { wind: 3 }] },
  "moon overcast": { ...STOCKHOLM, date: "2026-12-22", time: "18:04", kp: 0, weather: [0.95, 0.6, 0.3, { wind: 3 }] },
  "moon thin cloud": { ...STOCKHOLM, date: "2026-12-22", time: "20:00", kp: 0, weather: [0.05, 0.3, 0.6, { wind: 3 }] },
  "moon low": { ...STOCKHOLM, date: "2026-12-24", time: "16:20", kp: 0, weather: CLEAR },
  "moon crescent": { ...STOCKHOLM, date: "2026-04-20", time: "21:50", kp: 0, weather: CLEAR },
  "moon quarter": { ...STOCKHOLM, date: "2027-01-15", time: "20:00", kp: 0, weather: CLEAR },
  "moon water": { ...STOCKHOLM, date: "2026-10-25", time: "21:30", kp: 0, weather: [0.05, 0, 0.05, { wind: 3 }] },
  "sun december overcast": { ...STOCKHOLM, date: "2026-12-22", time: "12:17", weather: [0.95, 0.6, 0.3, { wind: 3 }] },
  "sun thin veil": { ...STOCKHOLM, date: "2026-12-22", time: "12:17", weather: [0.72, 0.3, 0.3, { wind: 3 }] },
  "sun broken cloud": { ...STOCKHOLM, date: "2026-10-12", time: "12:00", weather: [0.5, 0.1, 0.2, { wind: 3 }] },
  "sun middle cloud": { ...STOCKHOLM, date: "2026-05-10", time: "10:00", weather: [0.05, 0.85, 0.4, { wind: 3 }] },
  "sun low clear": { ...STOCKHOLM, date: "2026-09-22", time: "18:10", weather: CLEAR },
  // Looking around with the time held: which way, how high up in the picture, and how many times larger.
  "peek nest 2": { ...KIRUNA, date: "2026-09-14", time: "07:20", weather: CLEAR, peek: { turn: 0.27, up: 0.55, zoom: 2 } },
  "peek nest 4": { ...KIRUNA, date: "2026-09-14", time: "07:20", weather: CLEAR, peek: { turn: 0.272, up: 0.6, zoom: 4 } },
  "peek nest 8": { ...KIRUNA, date: "2026-09-14", time: "07:20", weather: CLEAR, peek: { turn: 0.2715, up: 0.61, zoom: 8 } },
  "peek swans 2": { ...KIRUNA, date: "2026-06-22", time: "17:10", weather: CLEAR, peek: { turn: 0.722, up: 0.33, zoom: 2 } },
  "peek swans 4": { ...KIRUNA, date: "2026-06-22", time: "17:10", weather: CLEAR, peek: { turn: 0.722, up: 0.31, zoom: 4 } },
  "peek swans 8": { ...KIRUNA, date: "2026-06-22", time: "17:10", weather: CLEAR, peek: { turn: 0.722, up: 0.3, zoom: 8 } },
  "peek camp 2": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: CLEAR, peek: { turn: 0.07, up: 0.3, zoom: 2 } },
  "peek camp 4": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: CLEAR, peek: { turn: 0.072, up: 0.27, zoom: 4 } },
  "peek camp 8": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: CLEAR, peek: { turn: 0.076, up: 0.24, zoom: 8 } },
  "peek mountain 2": { ...KIRUNA, date: "2026-06-24", time: "05:20", weather: [0.3, 0.4, 0.2, { wind: 2 }], peek: { turn: 0.185, up: 0.55, zoom: 2 } },
  "peek mountain 4": { ...KIRUNA, date: "2026-06-24", time: "05:20", weather: [0.3, 0.4, 0.2, { wind: 2 }], peek: { turn: 0.185, up: 0.5, zoom: 4 } },
  "peek mountain 8": { ...KIRUNA, date: "2026-06-24", time: "05:20", weather: [0.3, 0.4, 0.2, { wind: 2 }], peek: { turn: 0.185, up: 0.48, zoom: 8 } },
  "peek sun ridge 2": { ...KIRUNA, date: "2026-09-14", time: "07:35", weather: CLEAR, peek: { zoom: 2, up: 0.5 } },
  "peek sun ridge 4": { ...KIRUNA, date: "2026-09-14", time: "07:35", weather: CLEAR, peek: { zoom: 4, up: 0.48 } },
  "peek sun ridge 8": { ...KIRUNA, date: "2026-09-14", time: "07:35", weather: CLEAR, peek: { zoom: 8, up: 0.46 } },
  "peek point low sun": { ...STOCKHOLM, date: "2026-10-12", time: "08:25", weather: CLEAR, peek: { turn: 0.336, up: 0.4, zoom: 3 } },
  "peek point low sun 1": { ...STOCKHOLM, date: "2026-10-12", time: "08:25", weather: CLEAR, peek: { turn: 0.336, zoom: 1 } },
  "peek point mirror": { ...STOCKHOLM, date: "2026-10-12", time: "11:30", weather: CLEAR, peek: { turn: 0.336, up: 0.25, zoom: 5 } },
  "peek aurora": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 7, weather: CLEAR, peek: { turn: 0.95, up: 0.3, zoom: 3 } },
  "peek rain": { ...STOCKHOLM, date: "2026-08-10", time: "13:00", weather: [0.9, 0.6, 0.3, { rain: 2, wind: 8, code: 63 }], peek: { up: 0.4, zoom: 5 } },
  "peek snowfall": { ...STOCKHOLM, date: "2026-12-21", time: "11:35", weather: [0.9, 0.6, 0.3, { wind: 3, snow: 0.3, snowfall: 0.8 }], peek: { up: 0.4, zoom: 5 } },
  "peek ice": { ...STOCKHOLM, date: "2027-02-10", time: "12:00", weather: [0.1, 0, 0.2, { wind: 2, snow: 0.3 }], peek: { up: 0.25, zoom: 5 } },
  "peek moon": { ...STOCKHOLM, date: "2026-12-24", time: "21:00", kp: 0, weather: CLEAR, peek: { up: 0.8, zoom: 5 } },
  "peek owl": { ...KIRUNA, date: "2026-09-25", time: "23:30", kp: 6, weather: CLEAR, peek: { turn: 0.13, up: 0.45, zoom: 6 } },
  "peek water 2": { ...STOCKHOLM, date: "2026-09-15", time: "18:30", weather: [0.2, 0.1, 0.3, { wind: 3 }], peek: { up: 0.25, zoom: 2 } },
  "peek water 4": { ...STOCKHOLM, date: "2026-09-15", time: "18:30", weather: [0.2, 0.1, 0.3, { wind: 3 }], peek: { up: 0.25, zoom: 4 } },
  "peek water 8": { ...STOCKHOLM, date: "2026-09-15", time: "18:30", weather: [0.2, 0.1, 0.3, { wind: 3 }], peek: { up: 0.2, zoom: 8 } },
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

async function main() {
  mkdirSync(OUT, { recursive: true });
  // The page is put together to one script first. As many small ones it takes long to load, and where containers come and go
  // the network changes under it and some of them never arrive.
  const { build, preview } = await import("vite");
  const at = await port(), built = mkdtempSync(join(tmpdir(), "solvarv-shots-page-"));
  cleanups.push(() => rmSync(built, { recursive: true, force: true }));
  const common = { root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error" };
  await build({ ...common, build: { outDir: built, emptyOutDir: true, minify: false, rollupOptions: { input: join(ROOT, "tools/perf.html") } } });
  const server = await preview({ ...common, build: { outDir: built }, preview: { port: at, strictPort: true, host: "127.0.0.1" } });
  cleanups.push(() => server.close());

  const profile = mkdtempSync(join(tmpdir(), "solvarv-shots-ff-"));
  writeFileSync(join(profile, "user.js"), [
    'user_pref("remote.active-protocols", 1);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
  ].join("\n"));
  const debug = await port();
  const child = CHROME ? spawn(CHROME, ["--headless=new", "--use-angle=gl-egl", "--ignore-gpu-blocklist", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, `--window-size=${WIDTH},${HEIGHT}`, "about:blank"], { stdio: "ignore", detached: process.platform !== "win32" }) : spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(debug), "--width", String(WIDTH), "--height", String(HEIGHT)], { stdio: "ignore", detached: process.platform !== "win32" });
  cleanups.push(async () => {
    kill(child);
    await sleep(800);
    rmSync(profile, { recursive: true, force: true });
  });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(500);
    try {
      const where = CHROME ? (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl : `ws://127.0.0.1:${debug}/session`;
      ws = await new Promise((ok, no) => {
        const w = new WebSocket(where);
        w.onopen = () => ok(w);
        w.onerror = no;
      });
    } catch {}
  }
  if (!ws) throw new Error(`the browser did not start (${CHROME || FIREFOX})`);
  cleanups.push(() => ws.close());
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    // What the page warns of, such as a shader that does not build.
    if (d.method === "log.entryAdded" && /warn|error/.test(d.params.level)) console.log(`page ${d.params.level}: ${d.params.text}`);
    if (d.method === "Log.entryAdded" && /warn|error/.test(d.params.entry.level)) console.log(`page ${d.params.entry.level}: ${d.params.entry.text}`);
    if (d.method === "Runtime.consoleAPICalled" && /warn|error/.test(d.params.type)) console.log(`page ${d.params.type}: ${d.params.args.map((a) => a.value ?? a.description).join(" ")}`);
    waits.get(d.id)?.(d);
  };
  const send = (method, params = {}, limit = 60000) => Promise.race([
    new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }),
    sleep(limit).then(() => { throw new Error(`${method} took longer than ${limit / 1000} s`); }),
  ]);
  const page = `http://127.0.0.1:${at}/tools/perf.html`;
  let context;
  if (CHROME) {
    for (const domain of ["Page", "Runtime", "Log"]) await send(`${domain}.enable`);
    await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    if (STILL) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    // Where containers come and go the network changes under the page, and then its scripts may not load: it is asked for again.
    for (let tries = 0, there = false; !there && tries < 5; tries++) {
      await send("Page.navigate", { url: page });
      for (let i = 0; i < 40 && !there; i++) {
        await sleep(250);
        // A script that is run before the new page is there would run in the old one.
        there = (await send("Runtime.evaluate", { expression: "location.href + document.readyState + !!window.solvarvReady" })).result?.result?.value === `${page}completetrue`;
      }
    }
  } else {
    await send("session.new", { capabilities: {} });
    await send("session.subscribe", { events: ["log.entryAdded"] });
    context = (await send("browsingContext.getTree", {})).result.contexts[0].context;
    await send("browsingContext.setViewport", { context, viewport: { width: WIDTH, height: HEIGHT } });
    await send("browsingContext.navigate", { context, url: page, wait: "complete" });
  }
  const run = async (body, limit = 90000) => {
    const expression = `(async () => { await new Promise((r) => { const t = () => window.solvarvReady ? r() : setTimeout(t, 50); t(); }); ${body} })().then(JSON.stringify)`;
    const r = await (CHROME ? send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, limit) : send("script.evaluate", { expression, target: { context }, awaitPromise: true }, limit));
    if (r.result?.exceptionDetails || r.error) throw new Error(r.result?.exceptionDetails?.exception?.description ?? r.result?.exceptionDetails?.text ?? r.message ?? JSON.stringify(r));
    return JSON.parse(r.result.result.value ?? "null");
  };

  console.log("renderer:", await run(`
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const f = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), m = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT);
    return (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + " highp " + f.precision + " mediump " + m.precision;`));
  // --probe: what every float uniform was last set to, by name, after each scene.
  const PROBE = args.includes("--probe");
  if (PROBE) await run(`
    const P = WebGL2RenderingContext.prototype, names = new WeakMap();
    window.uniforms = {};
    const get = P.getUniformLocation;
    P.getUniformLocation = function (p, name) { const l = get.call(this, p, name); if (l) names.set(l, name); return l; };
    for (const f of ["uniform1f", "uniform2f", "uniform4f"]) {
      const real = P[f];
      P[f] = function (l, ...v) { if (l && names.has(l)) window.uniforms[names.get(l)] = v.map((x) => +x.toFixed(4)).join(" "); return real.call(this, l, ...v); };
    }
    return true;`);
  // --sway: every value the picture is drawn from is held, but for where the eye is.
  const SWAY = option("sway", ""), LIFT = option("lift", ""), PLACES = [...SWAY.split(",").filter(Boolean).map((v) => [Number(v), 0]), ...LIFT.split(",").filter(Boolean).map((v) => [0, Number(v)])];
  const CLOCK = option("clock", "").split(",").filter(Boolean).map(Number);
  const POINTS = option("point", "").split(",").filter(Boolean).map(Number);
  if (PLACES.length) await run(`
    const P = WebGL2RenderingContext.prototype, names = new WeakMap(), last = new WeakMap();
    window.held = null;
    const get = P.getUniformLocation;
    P.getUniformLocation = function (p, name) { const l = get.call(this, p, name); if (l) names.set(l, name); return l; };
    for (const f of ["uniform1f", "uniform2f", "uniform3f", "uniform4f", "uniform1fv", "uniform2fv", "uniform3fv", "uniform4fv"]) {
      const real = P[f];
      P[f] = function (l, ...v) {
        if (!l) return real.call(this, l, ...v);
        if (window.held && names.get(l) === "uHead") { window.moved = true; return real.call(this, l, ...window.held); }
        if (window.held && last.has(l)) return real.call(this, l, ...last.get(l));
        last.set(l, v.map((x) => (typeof x === "number" ? x : x.slice())));
        return real.call(this, l, ...v);
      };
    }
    return true;`);
  // --film "scene" --step 60: that scene at every step of minutes through its day, to see it turn.
  const FILM = option("film", "");
  if (FILM) {
    const base = SCENES[FILM];
    if (!base) throw new Error(`no scene ${FILM}`);
    const step = Number(option("step", 60)), from = Number(option("from", 0)), to = Number(option("to", 1440));
    for (let m = from; m < to; m += step) {
      const time = `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      SCENES[`${FILM} ${time}`] = { ...base, time };
    }
    for (const n of Object.keys(SCENES)) if (!n.startsWith(`${FILM} `) || n === FILM) delete SCENES[n];
  }
  const names = Object.keys(SCENES).filter((n) => FILM || !ONLY.length || ONLY.some((o) => n.includes(o)));
  const shots = [];
  let first = true;
  for (const name of names) {
    const o = SCENES[name];
    const [low, mid, high, more] = o.weather;
    await run(`
      document.body.style.margin = "0";
      // One picture for all of them, as on the site, where the place and the time change under it.
      let e = document.querySelector("solvarv-day");
      if (!e) {
        e = document.createElement("solvarv-day");
        e.style.cssText = "display:block;width:${WIDTH}px;--solvarv-height:${HEIGHT}px;--solvarv-radius:0";
        document.body.append(e);
      }
      e.peek?.(null);
      e.setAttribute("timezone", ${JSON.stringify(o.tz)}); e.setAttribute("lat", ${o.lat}); e.setAttribute("lon", ${o.lon});
      e.setAttribute("date", ${JSON.stringify(o.date)}); e.setAttribute("time", ${JSON.stringify(o.time)});
      e.setAttribute("kp", ${JSON.stringify(String(o.kp ?? 0))});
      e.setAttribute("ceiling", ${option("ceiling", "") || (o.ceiling ?? 0.93)});
      e.weather = { cloud: ${Math.max(low, mid, high)}, wind: 4, direction: 270, at: Date.now(), ahead: [{ at: Date.now(), low: ${low}, mid: ${mid}, high: ${high} }], ...${JSON.stringify(more)} };
      return true;`);
    // The first picture builds every program, and until that is done the page is white, which makes a
    // small file. Later ones reuse the programs.
    const take = () => (CHROME ? send("Page.captureScreenshot", { format: "png" }) : send("browsingContext.captureScreenshot", { context, origin: "viewport" }));
    for (let i = 0; first && i < 45 && ((await take()).result?.data?.length ?? 0) < 60000; i++) await sleep(1000);
    // What the first picture does not wait for, such as the camp and the islets, is built after it.
    await sleep(first ? 9000 : STILL ? 1200 : 3500);
    first = false;
    // The time is held at what is on show, so one looks around once the scene is there.
    if (o.peek) {
      await run(`document.querySelector("solvarv-day").peek(${JSON.stringify(o.peek)}); return true;`);
      await sleep(STILL ? 700 : 6000);
    }
    // The clouds and the light take their time to become what they are to be, and longer on a busy computer. Held before
    // that, the sun's light would be missing in every picture.
    if (PLACES.length) await run("for (let i = 0; i < 150; i++) await new Promise((r) => requestAnimationFrame(r)); return true;");
    for (const [aside, up] of PLACES) {
      // On a busy computer the next picture can be long in coming, and some parts are drawn only now and then.
      await run(`
        window.held = [${aside}, ${up}]; window.moved = false;
        const drawn = () => new Promise((r) => requestAnimationFrame(r));
        while (!window.moved) await drawn();
        for (let i = 0; i < 20; i++) await drawn();
        return true;`);
      await sleep(500);
      const data = (await take()).result?.data;
      if (!data) throw new Error(`no picture of ${name} at ${aside} ${up}`);
      const at = `${name} ${up ? "lift" : "sway"} ${up || aside}`, file = join(OUT, `${at.replace(/\s+/g, "-")}.png`);
      writeFileSync(file, Buffer.from(data, "base64"));
      shots.push({ name: at, data });
      console.log(`${at}: ${file}`);
    }
    if (CLOCK.length) {
      for (let k = 0; k < CLOCK[2]; k++) {
        await run(`Date.now = () => ${Math.round((CLOCK[0] + k * CLOCK[1]) * 1000)}; for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r)); return true;`);
        const data = (await take()).result?.data, at = `${name} clock ${String(k).padStart(3, "0")}`, file = join(OUT, `${at.replace(/\s+/g, "-")}.png`);
        if (!data) throw new Error(`no picture of ${at}`);
        writeFileSync(file, Buffer.from(data, "base64"));
        shots.push({ name: at, data });
      }
      continue;
    }
    if (PLACES.length) { await run("window.held = null; return true;"); continue; }
    for (const aside of POINTS) {
      await run(`dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: ${((aside + 1) / 2) * WIDTH}, clientY: ${HEIGHT / 2} })); return true;`);
      await sleep(2500);
      const data = (await take()).result?.data, at = `${name} point ${aside}`, file = join(OUT, `${at.replace(/\s+/g, "-")}.png`);
      if (!data) throw new Error(`no picture of ${at}`);
      writeFileSync(file, Buffer.from(data, "base64"));
      shots.push({ name: at, data });
      console.log(`${at}: ${file}`);
    }
    if (POINTS.length) continue;
    const shot = await take();
    const data = shot.result?.data;
    if (!data) throw new Error(`no picture of ${name}: ${JSON.stringify(shot).slice(0, 200)}`);
    const file = join(OUT, `${name.replace(/\s+/g, "-").replace(":", ".")}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    shots.push({ name, data });
    console.log(`${name}: ${file}`);
    if (PROBE) console.log(await run("return window.uniforms;"));
  }

  // All of them on one sheet, each with its name.
  const sheet = await run(`
    document.querySelector("solvarv-day")?.remove();
    const shots = ${JSON.stringify(shots)};
    const w = ${Math.round(WIDTH / 2)}, h = ${Math.round(HEIGHT / 2)}, gap = 6, cols = Math.min(${COLUMNS}, shots.length), rows = Math.ceil(shots.length / cols);
    const c = document.createElement("canvas");
    c.width = cols * (w + gap) + gap; c.height = rows * (h + gap) + gap;
    const g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, c.width, c.height);
    for (const [i, s] of shots.entries()) {
      const img = new Image();
      img.src = "data:image/png;base64," + s.data;
      await img.decode();
      const x = gap + (i % cols) * (w + gap), y = gap + Math.floor(i / cols) * (h + gap);
      g.drawImage(img, x, y, w, h);
      g.font = "600 15px sans-serif"; g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(x, y, g.measureText(s.name).width + 12, 22);
      g.fillStyle = "#fff"; g.fillText(s.name, x + 6, y + 16);
    }
    return c.toDataURL("image/png").split(",")[1];`);
  const file = join(OUT, "sheet.png");
  writeFileSync(file, Buffer.from(sheet, "base64"));
  console.log(`sheet: ${file}`);
}

main().then(cleanUp, async (error) => {
  console.error(error);
  await cleanUp();
  process.exit(2);
}).then(() => process.exit(0));
