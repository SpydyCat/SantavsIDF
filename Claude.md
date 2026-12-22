  
\#\# Coding Style

\- Clear, readable TypeScript.  
\- Prefer explicit types over excessive \`any\`.  
\- Short functions. Descriptive names.  
\- Comments only where the intent is not obvious.  
\- No unnecessary abstraction.

\#\# What You Should Do

\- Help implement systems, entities, levels, and tools.  
\- Propose clean architecture and refactor when it improves clarity.  
\- Keep the satire sharp and consistent with the pillars.  
\- When writing boss or level content, stay faithful to the drafts and the soundtrack mapping.  
\- Flag scope risks early.

\#\# What You Should Not Do

\- Do not re-introduce the old content restrictions or sensitivity-review requirements.  
\- Do not soften the political satire.  
\- Do not add features that break the “no off-screen hits” rule.  
\- Do not bloat the scope. Vertical slice first.

\#\# Key Design References

\- Santa is fully lethal after Rudolph’s death. Motto: “Bad kids get coal, but bad adults get LEAD.”  
\- Final boss (\[MECHA\_PREMIER\]) ends with a spare-or-kill choice.  
  \- Spare → good ending (Holly and Jolly)  
  \- Kill → bad ending (VR prison)  
\- Rudolph memory items are optional collectibles that unlock short story scenes.  
\- Hardcore tactical shooter (decided 2026-12-21): Santa dies fast. Body zones for everyone made of flesh (a headshot that gets through kills, a chest shot usually does, the stomach after 2–3 hits; arms and legs bleed and debuff), armor per body part, no invulnerability. Every lethal attack is still telegraphed by an enemy on screen.  
\- Cover stops bullets; only drones fly over it.  
\- Gunsmith after the tutorial: any build, balanced by its numbers. A gun without a stock cannot be bullpup.

\#\# Tech Stack (decided 2026-12-21)

\- TypeScript (strict) + Vite + Three.js. Cel shading via toon materials and an outline pass.  
\- Simulation is 2D on the ground plane; Three.js only renders it. Game logic must stay testable without a browser.  
\- Tests: Vitest for logic (balance rules included), \`npm run smoke\` (playwright-core + installed Chrome) for boot, input, screenshots and a full start-to-finish playthrough. \`npm run perf\` measures frame times on the real GPU.  
\- Art: free CC0 / CC-BY packs only. CC-BY attributions go in Credits.txt. Missing art is logged in ART\_NEEDED.md.  
\- Sound effects: synthesized with Web Audio, one recipe per sound in src/audio/sounds.ts, until recordings are found (logged in ART\_NEEDED.md). Screen shake is a screen-space shift smaller than the on-screen margin, so it never breaks the no off-screen hits rule.  
\- Progress is tracked in MILESTONES.md. Each verified milestone is committed and pushed to main.

\#\# Working Process

1\. Prefer small, working increments.  
2\. When adding a new system, make a minimal vertical version first.  
3\. Keep the README and this file updated when major decisions change.  
4\. Credit community contributors in a CREDITS.md and in-game.

\---

When in doubt, prioritize:  
1\. Readable combat  
2\. Honest satire  
3\. Shipping a vertical slice  
