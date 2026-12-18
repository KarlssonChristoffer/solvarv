// `npm run manifest` writes custom-elements.json: every tag, attribute, property, event, CSS property
// and part, read from the JSDoc in src/. Editors, Storybook and doc viewers read it.
export default {
  // Every file with a component in it, and the classes they are built on.
  globs: [
    "src/{year,day,clock,moon,aurora,earth,when,theme,team,daylight,month,favicon}.ts",
    "src/{chip,weather,lines,pill,picture,element}.ts",
  ],
  outdir: ".",
  litelement: false,
  plugins: [
    {
      name: "solvarv-public-only",
      // Leave out what is private or protected: users cannot reach it.
      packageLinkPhase({ customElementsManifest }) {
        for (const mod of customElementsManifest.modules) {
          // define() in element.ts wraps customElements.define, which the analyzer takes for a tag called "name".
          mod.exports = mod.exports?.filter((e) => e.kind !== "custom-element-definition" || e.name !== "name");
          for (const decl of mod.declarations ?? []) {
            // Observed only to notice a change of colour, not settings.
            if (decl.attributes) decl.attributes = decl.attributes.filter((a) => a.name !== "style" && a.name !== "class");
            // The lines fire an event whose name each one sets: the analyzer sees it without a name.
            if (decl.events) decl.events = decl.events.filter((e) => e.name);
            if (decl.members) {
              decl.members = decl.members.filter(
                (m) => !m.privacy && !m.name.startsWith("#") && m.name !== "observedAttributes",
              );
            }
          }
        }
      },
    },
  ],
};
