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

/** The fragment shader the browser is given, in a browser that has the side builder or not, on a system. */
async function given(hurried: boolean, side: boolean, system: string): Promise<string> {
  vi.resetModules();
  vi.stubGlobal("navigator", { userAgent: `Mozilla/5.0 (${system})` });
  const sources: string[] = [];
  const gl = new Proxy({}, {
    get: (_, name: string) => /^[A-Z_0-9]+$/.test(name) ? name : (...a: unknown[]) => {
      if (name === "shaderSource") sources.push(a[1] as string);
      if (name === "isContextLost") return false;
      return name === "getExtension" ? (side ? {} : null) : {};
    },
  });
  const { context, program: make } = await import("../src/gl.js");
  const own = context({ getContext: () => gl, getRootNode: () => ({}) } as unknown as HTMLCanvasElement)!;
  make(own, "void main() {}", "void main() {}", hurried);
  vi.unstubAllGlobals();
  return sources[1]!;
}
it("builds a program the faster way only where the page waits for it and it helps: Firefox on Windows", async () => {
  expect(await given(true, false, "Windows NT 10.0")).toContain("isnan");
  expect(await given(false, false, "Windows NT 10.0")).not.toContain("isnan");
  expect(await given(true, true, "Windows NT 10.0")).not.toContain("isnan");
  expect(await given(true, false, "X11; Linux x86_64")).not.toContain("isnan");
});
