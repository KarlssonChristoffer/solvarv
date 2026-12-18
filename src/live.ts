// What is fetched from the outside. Only used by components with `live`, or when called by hand.

async function get(url: string): Promise<unknown> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(12_000), referrerPolicy: "no-referrer", credentials: "omit" });
  if (!answer.ok) throw new Error(`solvarv: ${new URL(url).host} answered ${answer.status}`);
  return answer.json();
}
const kept = new Map<string, { at: number; what: Promise<unknown> }>();
/** The same question within ten minutes is only asked once. */
function ask(url: string): Promise<unknown> {
  const old = kept.get(url);
  if (old && Date.now() - old.at < 600_000) return old.what;
  const what = get(url);
  kept.set(url, { at: Date.now(), what });
  what.catch(() => kept.delete(url));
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
  /** The clouds of the hours that come, a day ahead. */
  ahead: { at: number; cloud: number }[];
};
export type WeatherSource = (place: { lat: number; lon: number }) => Promise<Partial<Weather>>;

const share = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));
const some = (v: unknown) => Math.max(0, Number(v) || 0);
/** Anything handed in as weather, with what is missing filled in as a clear and dry moment. */
export function asWeather(w: Partial<Weather> | null | undefined): Weather | null {
  if (!w || typeof w !== "object") return null;
  const at = Number(w.at);
  const temperature = Number(w.temperature);
  return {
    at: Number.isFinite(at) ? at : Date.now(),
    cloud: share(w.cloud),
    temperature: Number.isFinite(temperature) ? temperature : NaN,
    rain: some(w.rain), snowfall: some(w.snowfall), snow: some(w.snow), wind: some(w.wind),
    ahead: Array.isArray(w.ahead) ? w.ahead.map((h) => ({ at: Number(h.at), cloud: share(h.cloud) })).filter((h) => Number.isFinite(h.at)) : [],
  };
}

/** From Open-Meteo. The place is rounded to about a kilometre, which is as fine as the weather is known. */
const openMeteo: WeatherSource = async ({ lat, lon }) => {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,cloud_cover,rain,showers,snowfall,snow_depth,wind_speed_10m&hourly=cloud_cover&forecast_hours=24&wind_speed_unit=ms&timeformat=unixtime`;
  const { current: now, hourly } = (await ask(url)) as { current?: Record<string, number>; hourly?: { time: number[]; cloud_cover: number[] } };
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
    ahead: (hourly?.time ?? []).map((t, i) => ({ at: t * 1000, cloud: (hourly!.cloud_cover[i] ?? 0) / 100 })),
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
  const lat = Number(place.lat), lon = Number(place.lon);
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 360)) return Promise.reject(new Error("solvarv: weatherNow needs a lat and a lon"));
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const old = weathers.get(key);
  if (old && Date.now() - old.at < 600_000) return old.what;
  const from = source;
  const what = Promise.resolve().then(() => from({ lat, lon })).then((w) => {
    const all = asWeather(w);
    if (!all) throw new Error("solvarv: the weather source gave no weather");
    return all;
  });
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

/** The weather of one component: what it was handed, or with `live` what is asked for, again every
 *  quarter while the component is on the page. */
export class Feed {
  #host: HTMLElement & { refresh(): void };
  #place: () => { lat: number; lon: number };
  #own: Weather | null = null;
  #got: { key: string; weather: Weather } | null = null;
  #asked = "";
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
        host.refresh();
      }, (error) => console.warn(error));
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => {
        this.#asked = "";
        if (host.isConnected) host.refresh();
      }, 900_000);
    }
    return this.#got?.key === key ? this.#got.weather : null;
  }
}
