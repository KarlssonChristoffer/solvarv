// What is fetched from the outside. Only used by components with `live`, or when called by hand.

async function get(url: string): Promise<unknown> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(12_000), referrerPolicy: "no-referrer", credentials: "omit" });
  if (!answer.ok) throw new Error(`solvarv: ${new URL(url).host} answered ${answer.status}`);
  return answer.json();
}
const kept = new Map<string, { at: number; what: Promise<unknown> }>();
/** Takes out what is too old to be used again, once there is much of it: a page may ask about any number of places. */
function tidy(all: Map<string, { at: number }>) {
  if (all.size < 200) return;
  for (const [key, one] of all) if (Date.now() - one.at >= 600_000) all.delete(key);
  // All of it is fresh: the oldest go, which are the first.
  for (const key of all.keys()) { if (all.size < 200) break; all.delete(key); }
}
/** The same question within ten minutes is only asked once. */
function ask(url: string): Promise<unknown> {
  const old = kept.get(url);
  if (old && Date.now() - old.at < 600_000) return old.what;
  const what = get(url);
  tidy(kept);
  kept.set(url, { at: Date.now(), what });
  what.catch(() => { if (kept.get(url)?.what === what) kept.delete(url); });
  return what;
}

/** How strong the storm in the Earth's magnetic field is, 0 to 9, over the last three hours measured. From NOAA. */
export async function stormNow(): Promise<number> {
  const rows = (await ask("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json")) as { Kp: number }[];
  const kp = Number(rows.at(-1)?.Kp);
  if (!Number.isFinite(kp)) throw new Error("solvarv: no Kp in the answer from NOAA");
  return Math.min(9, Math.max(0, kp));
}

/** The weather at a place. All of it is as measured or worked out for now, but `ahead`. */
export type Weather = {
  /** When it is from, in ms. */
  at: number;
  /** How much of the sky is covered by clouds, 0 to 1. */
  cloud: number;
  /** Degrees Celsius. */
  temperature: number;
  /** Rain falling, in mm an hour. */
  rain: number;
  /** Snow falling, in cm an hour. */
  snowfall: number;
  /** Snow on the ground, in metres. */
  snow: number;
  /** Wind, in metres a second. */
  wind: number;
  /** The strongest gusts, in metres a second. NaN when not known. */
  gust: number;
  /** Where the wind comes from, in degrees: 0 north, 90 east. NaN when not known. */
  direction: number;
  /** The UV index. NaN when not known. */
  uv: number;
  /** The kind of weather as a WMO weather code: 45 and 48 fog, 80 to 86 showers, 95 and up thunder. NaN when not known. */
  code: number;
  /** How hard the air is rising, as CAPE in joules a kilo: some hundreds build tall clouds. NaN when not known. */
  cape: number;
  /** How far one can see, in metres. NaN when not known. */
  visibility: number;
  /** The clouds of the hours that come, a day ahead. */
  ahead: Hour[];
  /** The names of what was handed in. The rest is filled in, and is not known. */
  given: string[];
};
/** One hour ahead: all the clouds, and where the source says so the low, middle and high ones, 0 to 1, and the UV index. */
export type Hour = { at: number; cloud: number; low?: number; mid?: number; high?: number; uv?: number };
export type WeatherSource = (place: { lat: number; lon: number }) => Promise<Partial<Weather>>;

const share = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));
const some = (v: unknown) => Math.max(0, Number(v) || 0);
/** A number that may be left out: NaN then, and never under 0. */
const maybe = (v: unknown) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? NaN : Math.max(0, Number(v)));
function asHour(h: Partial<Hour> | null | undefined): Hour {
  // What is no hour at all has no time, and is left out with those.
  if (!h || typeof h !== "object") return { at: NaN, cloud: 0 };
  const hour: Hour = { at: Number(h.at), cloud: share(h.cloud) };
  for (const layer of ["low", "mid", "high"] as const) if (Number.isFinite(maybe(h[layer]))) hour[layer] = share(h[layer]);
  if (Number.isFinite(maybe(h.uv))) hour.uv = maybe(h.uv);
  return hour;
}
/** Anything handed in as weather, with what is missing filled in as a clear and dry moment. */
export function asWeather(w: Partial<Weather> | null | undefined): Weather | null {
  if (!w || typeof w !== "object") return null;
  const at = Number(w.at);
  const temperature = Number(w.temperature);
  const all = w as Record<string, unknown>;
  const given = ["cloud", "temperature", "rain", "snowfall", "snow", "wind", "gust", "direction", "uv", "code", "cape", "visibility"].filter((name) => all[name] !== null && all[name] !== undefined && Number.isFinite(Number(all[name])));
  return {
    given,
    at: Number.isFinite(at) ? at : Date.now(),
    cloud: share(w.cloud),
    temperature: Number.isFinite(temperature) ? temperature : NaN,
    rain: some(w.rain), snowfall: some(w.snowfall), snow: some(w.snow), wind: some(w.wind),
    gust: maybe(w.gust), direction: w.direction === null || w.direction === undefined ? NaN : ((Number(w.direction) % 360) + 360) % 360, uv: maybe(w.uv),
    code: maybe(w.code), cape: maybe(w.cape), visibility: maybe(w.visibility),
    ahead: Array.isArray(w.ahead) ? w.ahead.map(asHour).filter((h) => Number.isFinite(h.at)) : [],
  };
}

/** True when one of these was handed in with the weather, and not filled in. The clouds are also known from the hours ahead. */
export const gave = (w: Weather, ...names: string[]) => names.some((name) => w.given.includes(name) || (name === "cloud" && w.ahead.length > 0));

/** From Open-Meteo. The place is rounded to about a kilometre, which is as fine as the weather is known. */
const openMeteo: WeatherSource = async ({ lat, lon }) => {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,cloud_cover,rain,showers,snowfall,snow_depth,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,weather_code,cape,visibility&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,uv_index&forecast_hours=24&wind_speed_unit=ms&timeformat=unixtime`;
  const { current: now, hourly } = (await ask(url)) as { current?: Record<string, number>; hourly?: { time: number[] } & Record<string, (number | null)[]> };
  if (!now || !Number.isFinite(now.cloud_cover)) throw new Error("solvarv: no weather in the answer from Open-Meteo");
  // What fell is for the last quarter or so. An hour of the same is easier to think of.
  const hour = 3600 / (now.interval || 900);
  return {
    at: now.time! * 1000,
    cloud: now.cloud_cover! / 100,
    temperature: now.temperature_2m!,
    rain: ((now.rain ?? 0) + (now.showers ?? 0)) * hour,
    snowfall: (now.snowfall ?? 0) * hour,
    snow: now.snow_depth ?? 0,
    wind: now.wind_speed_10m ?? 0,
    gust: now.wind_gusts_10m,
    direction: now.wind_direction_10m,
    uv: now.uv_index,
    code: now.weather_code,
    cape: now.cape,
    visibility: now.visibility,
    ahead: (hourly?.time ?? []).map((t, i) => {
      const of = (name: string) => { const v = hourly![name]?.[i]; return typeof v === "number" ? v / 100 : undefined; };
      const uv = hourly!.uv_index?.[i];
      return { at: t * 1000, cloud: of("cloud_cover") ?? 0, low: of("cloud_cover_low"), mid: of("cloud_cover_mid"), high: of("cloud_cover_high"), uv: typeof uv === "number" ? uv : undefined };
    }),
  };
};

let source: WeatherSource = openMeteo;
const weathers = new Map<string, { at: number; what: Promise<Weather> }>();
/** Where `live` components and `weatherNow` get their weather. Hand in your own, such as a question to
 *  your own server, and nothing is asked of Open-Meteo. Without one, it is Open-Meteo again. */
export function weatherFrom(from?: WeatherSource | null) {
  source = from ?? openMeteo;
  weathers.clear();
}

/** The weather right now at a place. The same place within ten minutes is only asked for once. */
export function weatherNow(place: { lat: number; lon: number }): Promise<Weather> {
  const lat = Number(place.lat), east = Number(place.lon);
  // 350 east is 10 west: the same place, and the only way a source takes it.
  const lon = ((((east + 180) % 360) + 360) % 360) - 180;
  if (!(Math.abs(lat) <= 90) || !(Math.abs(east) <= 360)) return Promise.reject(new Error("solvarv: weatherNow needs a lat and a lon"));
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const old = weathers.get(key);
  if (old && Date.now() - old.at < 600_000) return old.what;
  const from = source;
  const what = Promise.resolve().then(() => from({ lat, lon })).then((w) => {
    const all = asWeather(w);
    if (!all) throw new Error("solvarv: the weather source gave no weather");
    return all;
  });
  tidy(weathers);
  weathers.set(key, { at: Date.now(), what });
  what.catch(() => { if (weathers.get(key)?.what === what) weathers.delete(key); });
  return what;
}

/** The clouds at a moment, from the hours ahead when it is one of them, else as they are now. */
export function cloudAt(w: Weather, ms: number): number {
  const hours = w.ahead;
  for (let i = 0; i < hours.length - 1; i++) {
    const a = hours[i]!, b = hours[i + 1]!;
    if (ms >= a.at && ms <= b.at) return a.cloud + ((b.cloud - a.cloud) * (ms - a.at)) / (b.at - a.at || 1);
  }
  return hours.length && ms > hours.at(-1)!.at ? hours.at(-1)!.cloud : w.cloud;
}

const QUARTER = 900_000, SOON = 30_000;
/** The weather of one component: what it was handed, or with `live` what is asked for, again every
 *  quarter while the component is on the page, and sooner when no answer came. */
export class Feed {
  #host: HTMLElement & { refresh(): void };
  #place: () => { lat: number; lon: number };
  #own: Weather | null = null;
  #got: { key: string; weather: Weather } | null = null;
  #asked = "";
  #lost = "";
  #wait = SOON; // until it is asked for again after a lost answer, twice as long each time
  #timer: ReturnType<typeof setTimeout> | undefined;
  constructor(host: HTMLElement & { lat: number; lon: number; refresh(): void }, place: () => { lat: number; lon: number } = () => host) {
    this.#host = host;
    this.#place = place;
  }

  /** Weather set by hand. It goes before what `live` gets. */
  get own(): Weather | null { return this.#own; }
  set own(w: Partial<Weather> | null | undefined) {
    this.#own = asWeather(w);
    this.#host.refresh();
  }

  /** True when the weather was asked for and no answer came. It is asked for again in half a minute, and then less and less often. */
  get lost(): boolean { return this.#lost !== "" && this.#lost === this.#asked; }

  /** The component has left the page: nothing is asked for on its behalf until it is back and draws again. */
  stop() {
    clearTimeout(this.#timer);
    this.#asked = "";
  }

  /** The weather to draw, or null when there is none, or none yet. */
  read(): Weather | null {
    if (this.#own) return this.#own;
    const host = this.#host;
    if (!host.hasAttribute("live")) return null;
    const { lat, lon } = this.#place();
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    if (this.#asked !== key) {
      this.#asked = key;
      weatherNow({ lat, lon }).then((weather) => {
        if (this.#asked !== key) return;
        this.#got = { key, weather };
        this.#lost = "";
        this.#wait = SOON;
        host.refresh();
      }, (error) => {
        console.warn(error);
        if (this.#asked !== key) return;
        this.#lost = key;
        this.#again(this.#wait);
        this.#wait = Math.min(QUARTER, this.#wait * 2);
        host.refresh();
      });
      this.#again(QUARTER);
    }
    return this.#got?.key === key ? this.#got.weather : null;
  }
  #again(ms: number) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#asked = "";
      if (this.#host.isConnected) this.#host.refresh();
    }, ms);
  }
}
