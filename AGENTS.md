# solvarv

Web components that show timestamps against the light that was outside. TypeScript, no runtime
dependencies (React is an optional peer). The showcase built from this repo is solvarv.xyz.

## Commands

- Install: `npm ci`
- Typecheck: `npm run check`
- All tests: `npm test`
- One test file: `npx vitest run test/sun.test.ts`
- Build the site, into `site/`: `npm run build:demo`
- Build the npm package, into `dist/`: `npm run build`
- Showcase while you work: `npm run dev` (port 5186)

## Done means

- `npm run check`, `npm test` and `npm run build:demo` pass. CI runs the same three.
- Changed behaviour has a test that failed before the change.
- You ran the changed thing and say what you saw.

## Git and publishing

- Work on your own branch. Commit and push after every working step and before every pause: the
  workspace this is worked on in is not backed up.
- Open a pull request. Don't push to `main`, and don't merge without the owner's word: `main`
  publishes solvarv.xyz by itself, within minutes (`tools/autodeploy/README.md`).
- `npm run deploy` also puts your checkout on the live site. Only on the owner's word.
- The package is also on npm as `solvarv`. Publishing there is for the owner only.
- Ask before adding a dependency.

## Layout

- `src/`: the components. `test/`: Vitest tests.
- `index.html`, `year/`, `day/`, `space/`, `clock/`, `lines/`: the pages of the site. `demo/` has their scripts
  and styles, one of each per page. The navigation and the list of pages are in `demo/nav.ts`.
- `twin/`: a separate page, typechecked and tested but not part of the site build.
- `garmin/`: the watch face. The three commands above don't build it.
- `tools/`: pictures, films, performance and publishing.

## Pictures

- On tincan or in a workspace, headless Chrome needs `--use-angle=gl-egl --ignore-gpu-blocklist` to
  draw on the graphics card.
- `tools/shots.mjs` and `tools/film.mjs` use headless Firefox instead.
