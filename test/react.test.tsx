import { expect, test } from "vitest";
import "../src/react";
import "../src/index";

// Mostly for the type check: these props must be allowed in JSX. Importing the package here
// also shows that it loads without a browser, as it must when a site is rendered on a server.
test("the components are known in JSX and load on a server", () => {
  const year = <solvarv-year moments={[Date.now()]} lat={59.33} view="cells" onsolvarv-select={(e) => e.detail.count} />;
  expect(year.type).toBe("solvarv-year");
});
