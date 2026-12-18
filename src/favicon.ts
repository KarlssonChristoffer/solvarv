import { SolvarvElement } from "./element.js";
import { skyAt, skyGlyph, visitorPlace } from "./sky.js";
import type { Place } from "./sun.js";
import { glyphInks } from "./when.js";

/** Draws nothing on the page. Makes the page's icon the sky right now: the sun on its way by day,
 *  the moon as it is lit by night. Without `lat` and `lon` it is the visitor's sky. */
export class SolvarvFavicon extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "time"];
  protected override readonly unseen = true;
  #tick: ReturnType<typeof setInterval> | undefined;
  #link: HTMLLinkElement | null = null;
  #old: string | null = null;
  #type: string | null = null;

  override get place(): Place {
    return this.hasAttribute("lat") && this.hasAttribute("lon") ? super.place : visitorPlace();
  }

  get moment(): number {
    const at = Date.parse(this.getAttribute("time") ?? "");
    return Number.isFinite(at) ? at : Date.now();
  }

  protected template() { return `<style>:host { display: none !important; }</style>`; }

  override connectedCallback() {
    super.connectedCallback();
    this.#tick = setInterval(() => this.refresh(), 5 * 60_000);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    // The page gets its own icon back.
    if (this.#link) {
      if (this.#old === null) this.#link.remove();
      else {
        this.#link.href = this.#old;
        if (this.#type) this.#link.type = this.#type;
        else this.#link.removeAttribute("type");
      }
      this.#link = null;
    }
    super.disconnectedCallback();
  }

  protected draw() {
    if (!this.#link) {
      this.#link = document.head.querySelector<HTMLLinkElement>('link[rel~="icon"]');
      this.#old = this.#link?.getAttribute("href") ?? null;
      this.#type = this.#link?.getAttribute("type") ?? null;
      if (!this.#link) this.#link = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
    }
    // A tab is light or dark whatever the page is, so the icon always has the lighter skies: they show on both.
    const inks = glyphInks({ ...this.inks, surface: [255, 255, 255] });
    const svg = skyGlyph(skyAt(this.moment, this.place), inks, this.place.lat < 0);
    this.#link.type = "image/svg+xml";
    this.#link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
}
