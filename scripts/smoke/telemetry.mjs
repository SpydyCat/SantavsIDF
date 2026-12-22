// Play telemetry for the balance pass: how a scripted run actually went.

/** Tops Santa up with the testing cheat and returns how much health it added. */
export async function cheatHeal(page) {
  return page.evaluate(() => {
    const game = window.__game;
    const before = game.santa().hp;
    game.heal();
    return game.santa().hp - before;
  });
}

/** How often each sound has been asked for so far, to compare against later in the same run. */
export function soundCounts(page) {
  return page.evaluate(() => window.__audio.counts());
}

/** Prints one line about the play on the current screen: time, damage, healing, kills, deaths and the simulation's cost. */
export async function reportPlay(page, label, cheatHealed) {
  const t = await page.evaluate(() => {
    const g = window.__game;
    return { steps: g.steps, damage: g.damageTaken(), counts: g.eventCounts(), step: g.perf().step };
  });
  const minutes = t.steps / 3600;
  // Blast damage falls off with distance, so totals are fractional.
  const damage = Math.round(t.damage);
  console.log(
    `  ${label}: ${minutes.toFixed(1)} min of play, ${damage} damage taken (${Math.round(damage / minutes)} a minute), ` +
      `${t.counts.pickup ?? 0} cookies eaten, ${Math.round(cheatHealed)} health from the test cheat, ` +
      `${t.counts.enemyKilled ?? 0} kills, ${t.counts.santaDied ?? 0} deaths, simulation step p95 ${t.step.p95.toFixed(2)} ms`,
  );
}
