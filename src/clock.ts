import { still } from "./element.js";
import type { GL, Program } from "./gl.js";
import { SolvarvPicture } from "./picture.js";
import { DIAL } from "./scene-clock.js";
import { DAY, clockTime, sunDay, wallClock } from "./sun.js";

/** The time at a place. The rim is the light of that place's day, the glass is its sky right now.
 *
 * @tag solvarv-clock
 *
 * @attr {string} time - A date and time to hold it still at. The light glides there.
 *
 * @csspart face - The clock.
 * @csspart time - The time.
 * @csspart next - What comes next, such as sunset.
 */
export class SolvarvClock extends SolvarvPicture {
  static override observedAttributes = [...SolvarvPicture.observedAttributes, "time"];
  protected readonly scene = DIAL;
  protected readonly sharpest = 2;

  #tick: ReturnType<typeof setInterval> | undefined;
  #written = "";
  #shown = 0;
  #gliding = false;

  /** The moment it shows, in ms. Set `time` to a date and time to hold it still. */
  get moment(): number {
    return this.#held ?? Date.now();
  }
  get #held(): number | null {
    const held = Date.parse(this.getAttribute("time") ?? "");
    return Number.isFinite(held) ? held : null;
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === "time" && old !== value) this.#gliding = true;
    super.attributeChangedCallback(name, old, value);
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#tick = setInterval(() => this.wake(), 1000);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    super.disconnectedCallback();
  }

  protected template() {
    return `<style>
      :host { container-type: inline-size; }
      .face { position: relative; aspect-ratio: 1; }
      canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      .text { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; color: #fff; text-shadow: 0 0 .06em rgb(0 10 40 / .35), 0 .02em .45em rgb(0 10 40 / .5); }
      .face.plain { border: 2cqw solid var(--_night); border-radius: 50%; }
      .plain .text { color: var(--_ink); text-shadow: none; }
      time { font-size: 19cqw; line-height: 1; font-weight: 600; letter-spacing: -0.045em; }
      .next { margin-top: 1.6cqw; font-size: max(12px, 4.1cqw); line-height: 1.2; font-weight: 500; }
      @container (max-width: 179px) { .next { display: none; } }
    </style>
    <div class="face" part="face" role="img"><canvas part="canvas"></canvas><div class="text" aria-hidden="true"><time part="time"></time><span class="next" part="next"></span></div></div>`;
  }

  protected override ready() {
    super.ready();
    this.root.querySelector(".face")!.classList.toggle("plain", !this.works);
  }

  protected draw() {
    this.#written = "";
    this.#write(this.moment); // also before it has been on screen, for screen readers
    this.wake();
  }

  protected step(passed: number, first: boolean) {
    const moment = this.moment;
    let left = moment - this.#shown;
    // The light takes the short way to a new time: never more than one turn. The figures count along with it.
    left %= DAY;
    if (first || still() || Math.abs(left) < 500) this.#gliding = false;
    this.#shown = this.#gliding ? moment - left * Math.exp(-passed * 5) : moment;
    this.#write(this.#gliding ? this.#shown : moment);
    return { ...wallClock(this.#shown, this.timezone), moving: this.#gliding };
  }

  /** The passing second is only for a clock that runs. */
  protected override extra(gl: GL, p: Program) {
    const runs = this.#held === null && !still() && !this.hasAttribute("calm");
    gl.uniform1f(p.at("uSecond"), runs ? (this.#shown / 60_000) % 1 : -1);
  }

  #write(moment: number) {
    const { day, minute } = wallClock(moment, this.timezone);
    const time = clockTime(Math.floor(minute));
    if (time === this.#written) return;
    this.#written = time;
    const sun = sunDay(day, this.place);
    const coming = ([["sunrise", sun.sunrise], ["sunset", sun.sunset]] as const)
      .filter((e): e is readonly ["sunrise" | "sunset", number] => e[1] !== null && e[1] > minute)
      .sort((a, b) => a[1] - b[1])[0];
    let next = sun.daylight === 0 ? "no sun today" : sun.daylight >= 1439 ? "sun all night" : "";
    if (coming) next = `${coming[0]} ${clockTime(coming[1])}`;
    else if (!next) {
      const morning = sunDay(day + 1, this.place).sunrise;
      next = morning === null ? "" : `sunrise ${clockTime(morning)}`;
    }
    this.root.querySelector("time")!.textContent = time;
    this.root.querySelector(".next")!.textContent = next;
    this.root.querySelector(".face")!.setAttribute("aria-label", `${time}${next && `, ${next}`}`);
  }
}
