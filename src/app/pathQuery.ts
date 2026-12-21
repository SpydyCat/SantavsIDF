import type { Vec2 } from '../core/math';
import type { Game } from '../game/Game';
import { NavGrid } from '../world/NavGrid';

/**
 * Walking directions for the scripted playthroughs: a nav grid over the
 * current solids (rebuilt when a gate opens or Santa respawns), queried from
 * Santa's position. Changes nothing in the game.
 */
export function pathQuery(): (game: Game, target: Vec2) => Vec2 | null {
  let solids: Game['solids'] | null = null;
  let grid: NavGrid | null = null;
  return (game, target) => {
    if (!grid || solids !== game.solids) {
      solids = game.solids;
      grid = new NavGrid(game.level.width, game.level.depth, game.solids, 0.5);
    }
    grid.update(target);
    return grid.direction(game.santa.pos);
  };
}
