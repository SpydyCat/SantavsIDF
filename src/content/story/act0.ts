/** One card of a story sequence. */
export interface StoryBeat {
  /** Small line above the text: a chapter, a source. */
  kicker?: string;
  lines: string[];
  /** How the card reads: narration, a machine's log, an official statement, or the motto. */
  style: 'narration' | 'terminal' | 'statement' | 'motto';
  /** Rings the Rudolph bell once, after this many seconds on the card. */
  bell?: number;
}

/**
 * Act 0: The Crash (Design Doc §3). Santa's sleigh is shot down over Gaza and
 * Rudolph does not survive. The jokes stay on the machine and the statement;
 * the loss itself is played straight.
 */
export const ACT_0: readonly StoryBeat[] = [
  {
    kicker: 'ACT 0: THE CRASH',
    style: 'narration',
    lines: [
      'December 24th, 23:52. The sky over Gaza.',
      'Santa is running late. Rudolph leads the team in low, under the clouds, the way he always does when the weather turns.',
    ],
  },
  {
    kicker: 'AIR DEFENSE LOG',
    style: 'terminal',
    lines: [
      '[AUTOMATED] Unidentified aircraft. Low altitude. Heading north.',
      '[AUTOMATED] Ten heat signatures. One of them glowing red.',
      '[AUTOMATED] Target matched. Confidence: sufficient.',
      '[AUTOMATED] Interceptor away.',
    ],
  },
  {
    style: 'narration',
    lines: ['Rudolph sees it first. He always does.', 'He pulls the team hard to the left.', 'It is not enough.'],
  },
  {
    style: 'narration',
    // The bell lands on the last line, as it fades in.
    bell: 1.2,
    lines: [
      'Santa wakes up in the wreckage. The sleigh is in pieces. The sack, somehow, is not.',
      'Rudolph is lying a little way off, in the dust. His nose is still glowing, faintly.',
      'Santa sits with him until it stops.',
    ],
  },
  {
    kicker: 'OFFICIAL STATEMENT',
    style: 'statement',
    lines: [
      'Tonight our air defenses intercepted a hostile aerial threat over Gaza.',
      'The reindeer was a legitimate military target.',
      'An internal investigation has found no wrongdoing. The investigation took four minutes.',
    ],
  },
  {
    style: 'narration',
    lines: [
      'The presents still have to be delivered. But anything that takes off from here gets shot down.',
      'A rifle lies in the sand by the sleigh, dropped by the patrol that came to photograph the wreck. It arrived here as military aid. Santa decides to give it back, one round at a time.',
      'So before Santa can fly again, the sky has to be made safe. One layer at a time, starting with the radar.',
    ],
  },
  {
    kicker: 'ACT 1: GROUNDED',
    style: 'motto',
    lines: ['Bad kids get coal, but bad adults get LEAD.'],
  },
];
