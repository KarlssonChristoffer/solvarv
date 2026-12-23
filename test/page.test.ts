import { expect, test } from "vitest";
import { page } from "../vite.config";

test("what is fetched later does not bring the page's styles in once more, after the ones for phones", () => {
  const bundle = {
    "index.html": { type: "asset", fileName: "index.html", source: '<title>x</title><link rel="stylesheet" crossorigin href="./assets/base.css"><link rel="stylesheet" crossorigin href="./assets/phone.css">' },
    "clock/index.html": { type: "asset", fileName: "clock/index.html", source: '<link rel="stylesheet" href="../assets/base.css">' },
    "assets/base.css": { type: "asset", fileName: "assets/base.css", source: "a{color:red}" },
    "assets/phone.css": { type: "asset", fileName: "assets/phone.css", source: "a{color:blue}" },
    "assets/index.js": { type: "chunk", fileName: "assets/index.js", code: 'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./hole.js","./base.js","./base.css","./own.css"])))=>i.map(i=>d[i])\nload(()=>import("./hole.js"),__vite__mapDeps([0,1,2,3]))' },
  };
  page.generateBundle.handler(null, bundle);
  expect(String(bundle["index.html"].source)).toContain("<style>a{color:red}</style><style>a{color:blue}</style>");
  // The places in the list are asked for by number, so none may go.
  expect(bundle["assets/index.js"].code).toContain('m.f=["./hole.js","./base.js","./hole.js","./own.css"]');
});
