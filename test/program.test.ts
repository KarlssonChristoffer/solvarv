import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { program, type GL } from "../src/gl.js";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("sends a query after the fence of a program, as Firefox else hears of the fence a second late", () => {
  const calls: string[] = [];
  const gl = new Proxy({}, {
    get: (_, name: string) => {
      if (/^[A-Z_0-9]+$/.test(name)) return name;
      return () => {
        calls.push(name);
        if (name === "isContextLost") return false;
        return name === "getExtension" ? null : {};
      };
    },
  }) as unknown as GL;
  program(gl, "void main() {}", "void main() {}");
  const order = calls.filter((name) => /linkProgram|fenceSync|Query/.test(name));
  expect(order).toEqual(["linkProgram", "fenceSync", "createQuery", "beginQuery", "endQuery", "deleteQuery"]);
  // Reading it would hold up the page until the program is built.
  expect(calls).not.toContain("getQueryParameter");
});
