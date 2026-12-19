/** The places the demo pages know without asking. The first is where they start if nothing closer is known.
 *  The ones with a reason are offered in the place search as examples. */
export const PLACES = [
  { name: "Stockholm", lat: 59.33, lon: 18.07, zone: "Europe/Stockholm" },
  { name: "Kiruna", lat: 67.86, lon: 20.23, zone: "Europe/Stockholm", why: "Northern lights" },
  { name: "Longyearbyen", lat: 78.22, lon: 15.64, zone: "Arctic/Longyearbyen", why: "Polar night and midnight sun" },
  { name: "Reykjavík", lat: 64.15, lon: -21.94, zone: "Atlantic/Reykjavik" },
  { name: "New York", lat: 40.71, lon: -74.01, zone: "America/New_York" },
  { name: "Quito", lat: -0.18, lon: -78.47, zone: "America/Guayaquil" },
  { name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney", why: "Summer at Christmas" },
];
/** Five about a fifth of a turn apart, so that some have day while others have night. */
export const AROUND = [
  { name: "Longyearbyen", lat: 78.22, lon: 15.64, zone: "Arctic/Longyearbyen" },
  { name: "San Francisco", lat: 37.77, lon: -122.42, zone: "America/Los_Angeles" },
  { name: "Delhi", lat: 28.61, lon: 77.21, zone: "Asia/Kolkata" },
  { name: "São Paulo", lat: -23.55, lon: -46.63, zone: "America/Sao_Paulo" },
  { name: "Sydney", lat: -33.87, lon: 151.21, zone: "Australia/Sydney" },
];
