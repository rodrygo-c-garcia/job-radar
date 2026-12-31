/**
 * The numbers of the score that the panel says in words. They are the ones of
 * apps/api/src/analysis/domain/score-rules.ts, and a test compares them.
 */
export const SCORE_RULES = {
  /** The usual points of each group. Together they are 100. */
  weights: {
    technologies: 45,
    experience: 25,
    role: 15,
    desirable: 10,
    conditions: 5,
  },
  /** What something that he has only in part is worth. */
  partial: 0.5,
  /** The lowest score of each level. */
  minimums: { apply: 75, try: 50 },
  /** The highest score that a job can have with each problem. */
  brakes: {
    'not-from-here': 45,
    'main-technology-missing': 45,
    'unpaid-internship': 45,
    'internship-pay-unknown': 45,
    'above-his-experience': 60,
    'no-technologies': 70,
  },
  /** From how many missing years a job asks for too much. */
  yearsShort: 2,
} as const;

/**
 * The panel does not show a job with fewer points. It is only of the panel: the
 * API keeps them all.
 */
export const MINIMUM_SHOWN = SCORE_RULES.minimums.try;

export type BrakeName = keyof typeof SCORE_RULES.brakes;
export type GroupName = keyof typeof SCORE_RULES.weights;
