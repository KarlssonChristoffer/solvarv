/** The places the demo pages choose between. The first is where they start. */
export const PLACES = [
  { name: "Stockholm", lat: 59.33, lon: 18.07, zone: "Europe/Stockholm" },
  { name: "Kiruna", lat: 67.86, lon: 20.23, zone: "Europe/Stockholm" },
  { name: "Longyearbyen", lat: 78.22, lon: 15.64, zone: "Arctic/Longyearbyen" },
  { name: "Reykjavík", lat: 64.15, lon: -21.94, zone: "Atlantic/Reykjavik" },
  { name: "New York", lat: 40.71, lon: -74.01, zone: "America/New_York" },
  { name: "Quito", lat: -0.18, lon: -78.47, zone: "America/Guayaquil" },
  { name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney" },
];
/** Five about a fifth of a turn apart, so that some have day while others have night. */
export const AROUND = [
  { name: "Longyearbyen", lat: 78.22, lon: 15.64, zone: "Arctic/Longyearbyen" },
  { name: "San Francisco", lat: 37.77, lon: -122.42, zone: "America/Los_Angeles" },
  { name: "Delhi", lat: 28.61, lon: 77.21, zone: "Asia/Kolkata" },
  { name: "São Paulo", lat: -23.55, lon: -46.63, zone: "America/Sao_Paulo" },
  { name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney" },
];

/** A place the demo can show: where it is, and the clock it keeps. */
export type Spot = { name: string; lat: number; lon: number; zone: string; where?: string };

type Found = { name: string; latitude: number; longitude: number; timezone?: string; country?: string; admin1?: string };

/** Places by their name, from the same weather service the lake asks for its weather. */
export async function findPlaces(query: string, signal?: AbortSignal): Promise<Spot[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=en&format=json`;
  const got = (await (await fetch(url, { signal })).json()) as { results?: Found[] };
  return (got.results ?? [])
    .filter((f) => f.timezone)
    .map((f) => ({
      name: f.name,
      lat: Math.round(f.latitude * 100) / 100,
      lon: Math.round(f.longitude * 100) / 100,
      zone: f.timezone!,
      where: [f.admin1 !== f.name ? f.admin1 : null, f.country].filter(Boolean).join(", "),
    }));
}

/** Where the visitor most likely is, from the clock their device keeps: no position is asked for.
 *  A zone is named for its biggest city, so that city is the guess. Null if it cannot be told. */
export async function guessPlace(): Promise<Spot | null> {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!zone || !zone.includes("/")) return null;
  const known = PLACES.find((p) => p.zone === zone);
  if (known) return known;
  const city = zone.split("/").pop()!.replace(/_/g, " ");
  const found = await findPlaces(city).catch(() => []);
  return found.find((f) => f.zone === zone) ?? null;
}
