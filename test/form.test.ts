import { describe, expect, it } from "vitest";
import { auroraForm } from "../src/oval";

const night = Array.from({ length: 97 }, (_, i) => -6 + i / 8);
const forms = (kp: number, n = 20500, above = false) => night.map((h) => auroraForm(kp, h, n, above));
const share = (kp: number, form: string) => {
  let all = 0, hit = 0;
  for (let n = 20500; n < 20540; n++) for (const s of forms(kp, n)) { all++; if (s.form === form) hit++; }
  return hit / all;
};

describe("the form of the northern lights", () => {
  it("keeps a quiet night to still arcs", () => {
    for (const s of forms(0)) {
      expect(s.form).toBe("arc");
      expect(s.rays).toBe(0);
      expect(s.patches).toBe(0);
    }
    expect(share(2, "arc")).toBeGreaterThan(0.8);
  });

  it("breaks up now and then in a middling storm, and fades into patches after", () => {
    expect(share(4, "arc")).toBeGreaterThan(0.4);
    expect(share(4, "curtains")).toBeGreaterThan(0.03);
    expect(share(4, "curtains")).toBeLessThan(0.3);
    expect(share(4, "patches")).toBeGreaterThan(0.02);
    // The patches come when the rays have gone, not with them.
    for (let n = 20500; n < 20540; n++) for (const s of forms(4, n)) if (s.form === "patches") expect(s.rays).toBeLessThan(0.6);
  });

  it("is rayed nearly all night in a strong storm", () => {
    expect(share(8, "curtains")).toBeGreaterThan(0.85);
    expect(share(6, "arc")).toBe(0);
  });

  it("calls rays right above a corona", () => {
    const names = new Set(forms(8, 20500, true).map((s) => s.form));
    expect(names.has("corona")).toBe(true);
    expect(names.has("curtains")).toBe(false);
  });

  it("has more patches toward morning than in the evening", () => {
    const sum = (from: number, to: number) => {
      let v = 0;
      for (let n = 20500; n < 20560; n++) for (let h = from; h < to; h += 0.125) v += auroraForm(4, h, n).patches;
      return v;
    };
    expect(sum(1, 5)).toBeGreaterThan(sum(-5, -1) * 1.3);
  });

  it("changes smoothly through the night and stays within 0 to 1", () => {
    for (const kp of [1, 3, 5, 7, 9]) {
      let last = auroraForm(kp, -6, 20500);
      for (let h = -6; h <= 6; h += 0.01) {
        const s = auroraForm(kp, h, 20500);
        for (const k of ["rays", "folds", "patches"] as const) {
          expect(s[k]).toBeGreaterThanOrEqual(0);
          expect(s[k]).toBeLessThanOrEqual(1);
          expect(Math.abs(s[k] - last[k])).toBeLessThan(0.2);
        }
        last = s;
      }
    }
  });

  it("gives a night the same round every time, and another night another", () => {
    expect(auroraForm(4, 0.3, 20500)).toEqual(auroraForm(4, 0.3, 20500));
    const a = night.map((h) => auroraForm(4, h, 20500).rays.toFixed(2)).join();
    const b = night.map((h) => auroraForm(4, h, 20501).rays.toFixed(2)).join();
    expect(a).not.toBe(b);
  });
});
