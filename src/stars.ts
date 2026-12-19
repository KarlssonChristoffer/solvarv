// The stars a bare eye picks out first, and where they stand over a place. The positions are for
// the year 2000 and good to a tenth of a degree or so, which is less than a star is wide on a clock.
import { DAY } from "./sun.js";

const RAD = Math.PI / 180;

// Hours of right ascension, degrees of declination, magnitude, and how warm the light is: 0 blue, 1 red.
// All down to about magnitude 2.9, and the fainter ones that give the well-known figures their shape.
const BRIGHT = [
  6.752, -16.72, -1.46, 0.25, /* Sirius */ 6.399, -52.7, -0.74, 0.38, /* Canopus */ 14.66, -60.83, -0.27, 0.55, /* Rigil Kentaurus */
  14.261, 19.18, -0.05, 0.8, /* Arcturus */ 18.616, 38.78, 0.03, 0.25, /* Vega */ 5.278, 46.0, 0.08, 0.55, /* Capella */
  5.242, -8.2, 0.13, 0.1, /* Rigel */ 7.655, 5.22, 0.34, 0.4, /* Procyon */ 1.629, -57.24, 0.46, 0.1, /* Achernar */
  5.919, 7.41, 0.5, 1, /* Betelgeuse */ 14.064, -60.37, 0.61, 0.1, /* Hadar */ 19.846, 8.87, 0.77, 0.3, /* Altair */
  12.443, -63.1, 0.76, 0.1, /* Acrux */ 4.599, 16.51, 0.85, 0.9, /* Aldebaran */ 16.49, -26.43, 0.96, 1, /* Antares */
  13.42, -11.16, 0.97, 0.1, /* Spica */ 7.755, 28.03, 1.14, 0.75, /* Pollux */ 22.961, -29.62, 1.16, 0.25, /* Fomalhaut */
  20.69, 45.28, 1.25, 0.25, /* Deneb */ 12.795, -59.69, 1.25, 0.1, /* Mimosa */ 10.14, 11.97, 1.35, 0.15, /* Regulus */
  6.977, -28.97, 1.5, 0.1, /* Adhara */ 17.56, -37.1, 1.62, 0.1, /* Shaula */ 7.577, 31.89, 1.58, 0.25, /* Castor */
  12.519, -57.11, 1.63, 1, /* Gacrux */ 5.419, 6.35, 1.64, 0.1, /* Bellatrix */ 5.438, 28.61, 1.65, 0.15, /* Elnath */
  9.22, -69.72, 1.68, 0.25, /* Miaplacidus */ 5.604, -1.2, 1.69, 0.1, /* Alnilam */ 22.137, -46.96, 1.74, 0.15, /* Alnair */
  5.679, -1.94, 1.77, 0.1, /* Alnitak */ 12.9, 55.96, 1.77, 0.25, /* Alioth */ 11.062, 61.75, 1.79, 0.75, /* Dubhe */
  3.405, 49.86, 1.8, 0.4, /* Mirfak */ 7.14, -26.39, 1.84, 0.45, /* Wezen */ 8.158, -47.34, 1.78, 0.05, /* Regor */
  18.403, -34.38, 1.85, 0.2, /* Kaus Australis */ 8.375, -59.51, 1.86, 0.8, /* Avior */ 13.792, 49.31, 1.86, 0.1, /* Alkaid */
  17.622, -43.0, 1.87, 0.4, /* Sargas */ 5.992, 44.95, 1.9, 0.25, /* Menkalinan */ 16.811, -69.03, 1.92, 0.85, /* Atria */
  6.629, 16.4, 1.92, 0.25, /* Alhena */ 20.427, -56.74, 1.94, 0.1, /* Peacock */ 8.745, -54.71, 1.96, 0.25, /* Alsephina */
  6.378, -17.96, 1.98, 0.1, /* Mirzam */ 9.46, -8.66, 1.98, 0.85, /* Alphard */ 2.53, 89.26, 1.98, 0.45, /* Polaris */
  2.12, 23.46, 2.0, 0.8, /* Hamal */ 10.333, 19.84, 2.08, 0.8, /* Algieba */ 0.727, -17.99, 2.02, 0.75, /* Diphda */
  13.399, 54.93, 2.27, 0.25, /* Mizar */ 18.921, -26.3, 2.02, 0.1, /* Nunki */ 14.111, -36.37, 2.06, 0.75, /* Menkent */
  1.163, 35.62, 2.05, 1, /* Mirach */ 0.14, 29.09, 2.06, 0.15, /* Alpheratz */ 17.582, 12.56, 2.07, 0.3, /* Rasalhague */
  14.845, 74.16, 2.08, 0.85, /* Kochab */ 5.796, -9.67, 2.09, 0.1, /* Saiph */ 11.818, 14.57, 2.13, 0.25, /* Denebola */
  3.136, 40.96, 2.12, 0.15, /* Algol */ 22.711, -46.88, 2.1, 1, /* Tiaki */ 12.692, -48.96, 2.17, 0.25, /* Muhlifain */
  9.285, -59.28, 2.25, 0.35, /* Aspidiske */ 9.133, -43.43, 2.21, 0.9, /* Suhail */ 15.578, 26.71, 2.23, 0.25, /* Alphecca */
  5.533, -0.3, 2.23, 0.1, /* Mintaka */ 20.37, 40.26, 2.2, 0.45, /* Sadr */ 17.943, 51.49, 2.23, 0.9, /* Eltanin */
  0.675, 56.54, 2.23, 0.8, /* Schedar */ 8.06, -40.0, 2.25, 0.05, /* Naos */ 2.065, 42.33, 2.26, 0.8, /* Almach */
  0.153, 59.15, 2.27, 0.4, /* Caph */ 14.75, 27.07, 2.37, 0.7, /* Izar */ 16.006, -22.62, 2.32, 0.1, /* Dschubba */
  16.836, -34.29, 2.29, 0.8, /* Larawag */ 14.699, -47.39, 2.3, 0.1, /* Alpha Lupi */ 13.665, -53.47, 2.3, 0.1, /* Epsilon Centauri */
  14.592, -42.16, 2.31, 0.1, /* Eta Centauri */ 11.031, 56.38, 2.37, 0.25, /* Merak */ 0.438, -42.31, 2.39, 0.75, /* Ankaa */
  17.708, -39.03, 2.41, 0.1, /* Girtab */ 21.736, 9.88, 2.39, 0.9, /* Enif */ 23.063, 28.08, 2.42, 1, /* Scheat */
  17.173, -15.72, 2.43, 0.25, /* Sabik */ 11.897, 53.69, 2.44, 0.25, /* Phecda */ 7.401, -29.3, 2.45, 0.1, /* Aludra */
  21.31, 62.59, 2.51, 0.3, /* Alderamin */ 23.079, 15.21, 2.49, 0.2, /* Markab */ 20.77, 33.97, 2.46, 0.75, /* Aljanah */
  0.945, 60.72, 2.47, 0.1, /* Navi */ 9.368, -55.01, 2.5, 0.1, /* Markeb */ 11.235, 20.52, 2.56, 0.25, /* Zosma */
  16.091, -19.81, 2.62, 0.1, /* Acrab */ 1.43, 60.24, 2.68, 0.3, /* Ruchbah */ 1.907, 63.67, 3.37, 0.15, /* Segin */
  12.257, 57.03, 3.31, 0.25, /* Megrez */ 19.512, 27.96, 3.08, 0.75, /* Albireo */ 19.75, 45.13, 2.87, 0.2, /* Fawaris */
  0.221, 15.18, 2.83, 0.1, /* Algenib */ 15.283, -9.38, 2.61, 0.15, /* Zubeneschamali */ 14.848, -16.04, 2.75, 0.3, /* Zubenelgenubi */
  15.738, 6.43, 2.65, 0.8, /* Unukalhai */ 1.911, 20.81, 2.64, 0.25, /* Sheratan */ 12.263, -17.54, 2.59, 0.15, /* Gienah */
  12.573, -23.4, 2.65, 0.6, /* Kraz */ 12.498, -16.52, 2.95, 0.2, /* Algorab */ 12.252, -58.75, 2.8, 0.1, /* Imai */
  19.771, 10.61, 2.72, 0.9, /* Tarazed */ 18.982, 32.69, 3.24, 0.2, /* Sulafat */ 18.835, 33.36, 3.45, 0.2, /* Sheliak */
  13.036, 10.96, 2.83, 0.6, /* Vindemiatrix */ 12.694, -1.45, 2.74, 0.4, /* Porrima */ 12.934, 38.32, 2.9, 0.25, /* Cor Caroli */
  16.504, 21.49, 2.77, 0.6, /* Kornephoros */ 16.688, 31.6, 2.81, 0.5, /* Zeta Herculis */ 17.507, 52.3, 2.79, 0.6, /* Rastaban */
  15.345, 71.83, 3.05, 0.3, /* Pherkad */ 5.545, -17.82, 2.58, 0.4, /* Arneb */ 5.471, -20.76, 2.84, 0.55, /* Nihal */
  5.661, -34.07, 2.64, 0.15, /* Phact */ 3.038, 4.09, 2.53, 1, /* Menkar */ 16.619, -10.57, 2.56, 0.1, /* Zeta Ophiuchi */
  16.598, -28.22, 2.82, 0.1, /* Paikauhale */ 16.353, -25.59, 2.89, 0.1, /* Alniyat */ 15.981, -26.11, 2.89, 0.1, /* Fang */
  17.513, -37.3, 2.69, 0.1, /* Lesath */ 16.864, -38.05, 3.0, 0.1, /* Xamidimura */ 16.91, -42.36, 3.6, 0.8, /* Zeta Scorpii */
  17.203, -43.24, 3.33, 0.4, /* Eta Scorpii */ 17.793, -40.13, 3.0, 0.45, /* Iota Scorpii */ 18.35, -29.83, 2.7, 0.8, /* Kaus Media */
  18.466, -25.42, 2.81, 0.75, /* Kaus Borealis */ 19.044, -29.88, 2.6, 0.3, /* Ascella */ 18.761, -26.99, 3.17, 0.15, /* Phi Sagittarii */
  18.097, -30.42, 2.99, 0.75, /* Alnasl */ 19.116, -27.67, 3.32, 0.8, /* Tau Sagittarii */ 5.585, 9.93, 3.4, 0.1, /* Meissa */
  6.732, 25.13, 3.0, 0.7, /* Mebsuta */ 6.383, 22.51, 2.9, 1, /* Tejat */ 3.791, 24.11, 2.87, 0.15, /* Alcyone */
  5.627, 21.14, 3.0, 0.1, /* Tianguan */ 10.278, 23.42, 3.4, 0.4, /* Adhafera */ 11.237, 15.43, 3.3, 0.25, /* Chertan */
  9.764, 23.77, 2.98, 0.55, /* Epsilon Leonis */ 16.4, 61.51, 2.74, 0.6, /* Athebyne */ 21.478, 70.56, 3.2, 0.1, /* Alfirk */
  23.656, 77.63, 3.2, 0.75, /* Errai */ 3.902, 31.88, 2.85, 0.1, /* Zeta Persei */ 3.964, 40.01, 2.9, 0.1, /* Epsilon Persei */
  5.995, 37.21, 2.6, 0.2, /* Mahasim */ 4.95, 33.17, 2.7, 0.9, /* Hassaleh */ 13.911, 18.4, 2.68, 0.55, /* Muphrid */
  14.535, 38.31, 3.0, 0.3, /* Seginus */ 19.09, 13.86, 3.0, 0.25, /* Okab */ 13.926, -47.29, 2.55, 0.1, /* Zeta Centauri */
  12.139, -50.72, 2.6, 0.1, /* Delta Centauri */ 13.343, -36.71, 2.75, 0.25, /* Iota Centauri */ 14.975, -43.13, 2.68, 0.1, /* Beta Lupi */
  15.586, -41.17, 2.8, 0.1, /* Gamma Lupi */ 15.919, -63.43, 2.85, 0.4, /* Beta Trianguli Australis */ 15.315, -68.68, 2.9, 0.25, /* Gamma Trianguli Australis */
  21.899, -37.36, 3.0, 0.15, /* Aldhanab */ 0.429, -77.25, 2.8, 0.55, /* Beta Hydri */ 1.98, -61.57, 2.86, 0.4, /* Alpha Hydri */
  5.131, -5.09, 2.8, 0.3, /* Cursa */ 2.971, -40.3, 2.9, 0.3, /* Acamar */ 3.967, -13.51, 2.95, 1, /* Zaurak */
  16.239, -3.69, 2.7, 1, /* Yed Prior */ 17.725, 4.57, 2.77, 0.8, /* Cebalrai */ 21.784, -16.13, 2.85, 0.3, /* Deneb Algedi */
  21.526, -5.57, 2.9, 0.6, /* Sadalsuud */ 22.096, -0.32, 2.95, 0.6, /* Sadalmelik */ 12.62, -69.14, 2.7, 0.1, /* Alpha Muscae */
];

/** What each of them is called, in the order they stand above. */
const NAMES = "Sirius,Canopus,Rigil Kentaurus,Arcturus,Vega,Capella,Rigel,Procyon,Achernar,Betelgeuse,Hadar,Altair,Acrux,Aldebaran,Antares,Spica,Pollux,Fomalhaut,Deneb,Mimosa,Regulus,Adhara,Shaula,Castor,Gacrux,Bellatrix,Elnath,Miaplacidus,Alnilam,Alnair,Alnitak,Alioth,Dubhe,Mirfak,Wezen,Regor,Kaus Australis,Avior,Alkaid,Sargas,Menkalinan,Atria,Alhena,Peacock,Alsephina,Mirzam,Alphard,Polaris,Hamal,Algieba,Diphda,Mizar,Nunki,Menkent,Mirach,Alpheratz,Rasalhague,Kochab,Saiph,Denebola,Algol,Tiaki,Muhlifain,Aspidiske,Suhail,Alphecca,Mintaka,Sadr,Eltanin,Schedar,Naos,Almach,Caph,Izar,Dschubba,Larawag,Alpha Lupi,Epsilon Centauri,Eta Centauri,Merak,Ankaa,Girtab,Enif,Scheat,Sabik,Phecda,Aludra,Alderamin,Markab,Aljanah,Navi,Markeb,Zosma,Acrab,Ruchbah,Segin,Megrez,Albireo,Fawaris,Algenib,Zubeneschamali,Zubenelgenubi,Unukalhai,Sheratan,Gienah,Kraz,Algorab,Imai,Tarazed,Sulafat,Sheliak,Vindemiatrix,Porrima,Cor Caroli,Kornephoros,Zeta Herculis,Rastaban,Pherkad,Arneb,Nihal,Phact,Menkar,Zeta Ophiuchi,Paikauhale,Alniyat,Fang,Lesath,Xamidimura,Zeta Scorpii,Eta Scorpii,Iota Scorpii,Kaus Media,Kaus Borealis,Ascella,Phi Sagittarii,Alnasl,Tau Sagittarii,Meissa,Mebsuta,Tejat,Alcyone,Tianguan,Adhafera,Chertan,Epsilon Leonis,Athebyne,Alfirk,Errai,Zeta Persei,Epsilon Persei,Mahasim,Hassaleh,Muphrid,Seginus,Okab,Zeta Centauri,Delta Centauri,Iota Centauri,Beta Lupi,Gamma Lupi,Beta Trianguli Australis,Gamma Trianguli Australis,Aldhanab,Beta Hydri,Alpha Hydri,Cursa,Acamar,Zaurak,Yed Prior,Cebalrai,Deneb Algedi,Sadalsuud,Sadalmelik,Alpha Muscae".split(",");


/** Where the Milky Way has its pole and its middle, as a star would be written. */
const GALAXY = { pole: [12.8573, 27.128], core: [17.7603, -28.936] } as const;

export type Star = {
  /** Right ascension in radians. */
  ra: number;
  /** Sine and cosine of the declination. */
  sin: number; cos: number;
  /** How bright it looks, 0 to 1, with Sirius at 1. A step of one magnitude is a bit more than a third less. */
  bright: number;
  /** 0 for the blue ones, 1 for the red. */
  warm: number;
  /** What it is called. The made-up faint ones have no name. */
  name?: string;
};

const star = (hours: number, dec: number, magnitude: number, warm: number): Star => ({
  ra: hours * 15 * RAD, sin: Math.sin(dec * RAD), cos: Math.cos(dec * RAD),
  bright: Math.min(1, 10 ** (-0.18 * (magnitude + 1.46))), warm,
});

let all: Star[] | undefined;
/** The named stars first, the brightest at the head, then a dusting of faint ones. The faint ones are
 *  made up: there are too many real ones to carry, and no eye knows them apart. They lie thicker
 *  along the Milky Way, as the real ones do. */
export function stars(): Star[] {
  if (all) return all;
  all = [];
  for (let i = 0; i < BRIGHT.length; i += 4) all.push({ ...star(BRIGHT[i]!, BRIGHT[i + 1]!, BRIGHT[i + 2]!, BRIGHT[i + 3]!), name: NAMES[i / 4]! });
  const pole = [Math.cos(GALAXY.pole[1] * RAD) * Math.cos(GALAXY.pole[0] * 15 * RAD), Math.cos(GALAXY.pole[1] * RAD) * Math.sin(GALAXY.pole[0] * 15 * RAD), Math.sin(GALAXY.pole[1] * RAD)];
  let seed = 20261218;
  const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  while (all.length < 1500) {
    const z = next() * 2 - 1, turn = next() * 2 * Math.PI, flat = Math.sqrt(1 - z * z), chance = next(), dim = next(), tint = next();
    const off = z * pole[2]! + flat * (Math.cos(turn) * pole[0]! + Math.sin(turn) * pole[1]!);
    if (chance > 0.3 + 0.7 * Math.exp(-off * off * 9)) continue;
    // Each magnitude down there are about three times as many.
    all.push(star((turn / RAD) / 15, Math.asin(z) / RAD, 3.1 + 2.6 * Math.cbrt(dim), 0.15 + 0.6 * tint * tint));
  }
  return all;
}

/** How far the stars have turned over a place, in radians: the right ascension that is due south there. */
export function starTime(ms: number, lon: number): number {
  const days = ms / DAY - 10957.5;
  return ((280.46061837 + 360.98564736629 * days + lon) % 360) * RAD;
}

export type Overhead = { east: number; north: number; up: number };

/** A point among the stars as seen from the ground: how far east, north and up it is, each -1 to 1. */
export function overhead(ra: number, sin: number, cos: number, turned: number, lat: number): Overhead {
  const hour = turned - ra, phi = lat * RAD;
  return {
    east: -cos * Math.sin(hour),
    north: Math.cos(phi) * sin - Math.sin(phi) * cos * Math.cos(hour),
    up: Math.sin(phi) * sin + Math.cos(phi) * cos * Math.cos(hour),
  };
}

/** The Milky Way's pole and its middle over a place. */
export function galaxyOver(ms: number, lat: number, lon: number): { pole: Overhead; core: Overhead } {
  const turned = starTime(ms, lon);
  const at = ([hours, dec]: readonly [number, number]) => overhead(hours * 15 * RAD, Math.sin(dec * RAD), Math.cos(dec * RAD), turned, lat);
  return { pole: at(GALAXY.pole), core: at(GALAXY.core) };
}
