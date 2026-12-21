import { SolvarvDay } from "./day.js";
import type { Weather } from "./live.js";
import { dayStart, isoDay, solarDay, wallClock, type SunDay } from "./sun.js";

export type { AuroraSight } from "./oval.js";

/** The northern lights as they would stand over a place in a storm of a given strength. South of the
 *  equator they are the southern lights. It is the lake of `<solvarv-day>` at the darkest minute of
 *  tonight, or at the time it is given, under a clear sky.
 *
 * @tag solvarv-aurora
 *
 * @attr {number} kp - Strength of the storm, 0 to 9. Default 4.
 * @attr {boolean} live - Takes the strength measured last from NOAA.
 * @attr {string} time - A date and time to show. Default the darkest minute of tonight.
 *
 * @fires {CustomEvent<AuroraSight>} solvarv-aurora - What can be seen changed. `detail` is `sight`.
 *
 * @cssprop [--solvarv-height=auto] - Height of the picture. Without it, the width sets it.
 * @cssprop [--solvarv-radius=14px] - Corner radius.
 *
 * @csspart scene - The picture.
 */
export class SolvarvAurora extends SolvarvDay {
  protected override readonly sharpest = 1.25;
  protected override readonly path = 0;
  protected override readonly touch = false;
  protected override readonly seeksMoon = false;

  /** How strong the storm is, 0 to 9: `kp` if that is set, else what was measured last when it is `live`, else 4. */
  override get kp(): number {
    const set = this.number("kp", NaN, 9);
    if (!Number.isNaN(set)) return Math.max(0, set);
    return (this.hasAttribute("live") ? this.measured() : null) ?? 4;
  }
  override set kp(v: number | string | null) { super.kp = v; }

  /** The moment it shows, in ms. */
  get moment(): number {
    const held = this.stamp();
    if (Number.isFinite(held)) return held;
    const { day, minute } = wallClock(Date.now(), this.timezone);
    // The night that is, or the one that comes.
    const night = minute < 480 ? day : day + 1;
    return dayStart(night, this.timezone) + (solarDay(night, this.place).noon - 720) * 60_000;
  }

  /** The day of the moment it shows. It follows `time`, and cannot be set. */
  override get date(): string { return isoDay(wallClock(this.moment, this.timezone).day); }
  override set date(_v: string | null) {}
  /** Here `live` is the storm, and the sky is clear. */
  override get weather(): Weather | null { return null; }
  override set weather(_w: Partial<Weather> | null) {}
  protected override clouds() { return 0.08; }
  /** It looks toward the pole, where the lights are, whatever the time. */
  protected override facing() { return this.lat < 0 ? 0.5 : 0; }
  protected override rest(_sun: SunDay, ahead: number) { return (wallClock(this.moment, this.timezone).minute - ahead + 1440) % 1440; }

  protected override template() {
    return `<style>
      .scene { position: relative; width: 100%; height: var(--solvarv-height, auto); aspect-ratio: 1.9; overflow: hidden; border-radius: var(--solvarv-radius, 14px); background: linear-gradient(#0a1030, #0d4a3c 55%, #070b18); }
      canvas, svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    </style>
    <div class="scene" part="scene" role="img"><canvas part="canvas"></canvas></div>`;
  }

  protected override draw() {
    const { seen, facing, above, kp, dark } = this.sight;
    this.root.querySelector(".scene")!.setAttribute("aria-label",
      !dark ? "The night is too light for northern lights"
        : seen ? `${this.lat < 0 ? "Southern" : "Northern"} lights ${above ? "right above" : `to the ${facing}`}, Kp ${kp.toFixed(0)}` : "A clear night without northern lights");
    super.draw();
  }
}
