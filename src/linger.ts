/** How fast a day that is played through goes at each height of the sun. It takes its time while the
 *  sun comes up or goes down and the sky changes the most, and hurries through noon and midnight. */
const dwell = (altitude: number) => 1 + 3.5 * Math.exp(-(((altitude + 3) / 5) ** 2));

/** The pace with the sun at `altitude` on the day whose heights are in `curve`, against an even one.
 *  Once around takes as long as it would at an even pace. */
export function linger(curve: ArrayLike<number>, altitude: number): number {
  let all = 0;
  for (let i = 0; i < curve.length; i++) all += dwell(curve[i]!);
  return all / curve.length / dwell(altitude);
}
