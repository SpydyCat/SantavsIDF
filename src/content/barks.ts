/**
 * Combat barks: enemies talk like a military press office (Design Doc §5,
 * M5). The joke is the institution's language, never who the soldiers are.
 */
export type BarkKind = 'alert' | 'windup' | 'hurt' | 'shove' | 'shieldBroken' | 'bomb';

export type BarkSpeaker = 'techSoldier' | 'shieldOperator' | 'drone' | 'fpvDrone';

export const BARKS: Record<BarkSpeaker, Partial<Record<BarkKind, readonly string[]>>> = {
  techSoldier: {
    alert: [
      'Target acquired. Justification pending.',
      'Red suit, white beard. Fits the profile.',
      'Suspicious packages! Engage!',
      'He is delivering gifts. Classic cover story.',
      'Contact! Someone start drafting the statement.',
      'He has one of our rifles! Who signed for that?',
    ],
    windup: [
      'Precision fire!',
      'Surgical burst!',
      'Targeted operation in progress!',
      'Proportional response incoming!',
      'Warning shots! Aimed at you!',
    ],
    hurt: [
      'We will investigate ourselves for this!',
      'Unprovoked present!',
      'That was our rifle! Check the serial number!',
      'I was acting in self-defense!',
      'This is a regrettable incident!',
    ],
  },
  shieldOperator: {
    alert: [
      'Shield up. Strictly defensive posture.',
      'Moving in. For everyone’s safety.',
      'Crowd control engaged. Crowd of one.',
    ],
    shove: ['This is a de-escalation!', 'Push back! Non-lethally! Mostly!', 'Step back, sir! Sir!'],
    hurt: ['That was within protocol!', 'Who authorized flanking?!'],
    shieldBroken: [
      'The shield was never there. Officially.',
      'Shield lost. Blame the candy cane.',
      'Deny everything!',
    ],
  },
  drone: {
    alert: [
      '[AUTOMATED] Target matched. Confidence: sufficient.',
      '[AUTOMATED] New entry added to the list.',
      '[AUTOMATED] Strike pre-approved.',
    ],
    bomb: [
      '[AUTOMATED] Human review skipped. 0.2 s saved.',
      '[AUTOMATED] Collateral estimate: acceptable.',
      '[AUTOMATED] Precision munition released. Precision not guaranteed.',
    ],
  },
  fpvDrone: {
    alert: ['[AUTOMATED] One-way trip authorized.', '[AUTOMATED] Target selected. Reason: available.'],
    windup: [
      '[AUTOMATED] Locking on. No one is pressing a button.',
      '[AUTOMATED] Terminal guidance on. Accountability off.',
    ],
  },
};

/** What a squad says on the radio when it calls a drone on a Santa it cannot see. Santa listens in. */
export const DRONE_CALLS: readonly string[] = [
  "He's behind cover. Send the drone.",
  'Lost visual. The drone never needs one.',
  'Requesting air support. The press release is already written.',
  'Target is hiding. Flatten whatever he is hiding behind.',
  'He went quiet. Send the drone, then the statement.',
];

/** How likely each kind of bark is to be spoken when its moment comes (rate limits still apply). */
export const BARK_CHANCE: Record<BarkKind, number> = {
  alert: 1,
  windup: 0.35,
  hurt: 0.3,
  shove: 0.6,
  shieldBroken: 1,
  bomb: 0.5,
};
