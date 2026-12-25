// The landing page: what solvarv is, the way to each page, and how to install it.
import "./base";
import { codeSheets, type Tabs } from "./code";

/** What to hand to the one that writes the code. The README comes with the package, so it is the one for the version that was installed. */
const PROMPT = `Add solvarv to this project. It is an npm package of web components that show time against the light outside: a year as a ring around the sun, a day over a lake, the moon, the Earth, and small lines for timestamps, daylight and weather. They can be seen at https://solvarv.xyz

1. Run npm install solvarv
2. Read node_modules/solvarv/README.md before you write anything. It has every tag, attribute, event and CSS property. Do not guess them.
3. Import "solvarv" once, where the page's scripts start. In React 19, import "solvarv/react" instead, for the types.
4. Ask me which component I want and where, unless I have said so. Give it my place with lat, lon and timezone.
5. Set the --solvarv-* colours so that it fits the page it is on.`;
let byHand = false;
const HOW: Tabs = { label: "How to add it", names: ["Prompt", "npm"], at: () => Number(byHand), pick: (i) => (byHand = i === 1) };

codeSheets({ install: () => (byHand ? "npm install solvarv\n\n// in your page\nimport \"solvarv\";" : PROMPT) }, { install: HOW });
