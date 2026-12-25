import { expect, test } from "vitest";
import { strict } from "../src/gl";

test("a program that is slow to build gets the check that makes Windows build it faster, first thing in main", () => {
  const out = strict("in vec2 vAt;\nfloat f() { return 1.0; }\nvoid main() { outColor = vec4(f()); }");
  expect(out).toMatch(/^uniform highp float uNever;\n/);
  expect(out).toContain("void main() { if (isnan(uNever)) return; outColor");
  expect(out.match(/isnan/g)).toHaveLength(1);
  expect(strict("void main(void)\n{ }")).toContain("{ if (isnan(uNever)) return; }");
});
test("what has no main is left as it is", () => {
  expect(strict("float f() { return 1.0; }")).toBe("float f() { return 1.0; }");
});
