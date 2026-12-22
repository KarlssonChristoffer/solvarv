/** How the time runs when the page goes to a minute `to` on the wall on date `goal`, from the minute `from` on date
 *  `day`. The date runs first, to `start`, and then the hours run `by` minutes, back if below 0. Past midnight the date
 *  goes with them. On one date the time stays on it. Else it runs on, as the sun goes, unless that is most of the way
 *  round and back is much nearer. */
export function legs(day: number, goal: number, from: number, to: number): { start: number; by: number } {
  const on = (((to - from) % 1440) + 1440) % 1440;
  const by = day === goal ? to - from : on > 840 ? on - 1440 : on;
  // Where the hours pass midnight, the date they start on is the one next to it.
  return { by, start: to - by >= 1440 ? goal + 1 : to - by < 0 ? goal - 1 : goal };
}
