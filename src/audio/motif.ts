import type { Music } from './Music';
import type { Sfx } from './Sfx';

/** Seconds the music takes to fade away before the bell. */
const FADE_OUT = 0.6;
/** Seconds the music takes to come back once the moment has passed. */
export const MOTIF_RETURN = 1.5;

/**
 * The Rudolph motif (Design Doc §7): the music fades away, one sleigh bell
 * rings out, and then silence until whoever called it brings the music back.
 */
export function rudolphMotif(music: Music, sfx: Sfx, bellDelay = 0.7): void {
  music.fadeTo(0, FADE_OUT);
  sfx.play('rudolphBell', { delay: bellDelay });
}
