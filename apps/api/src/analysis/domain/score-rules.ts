import type { JobLevel, JobRole, RequirementStatus } from './job-reading.js';

/**
 * All the numbers of the score, to tune them here. Raise the version with every
 * change, so the stored scores are computed again.
 */
export const SCORE_RULES = {
  version: 2,

  /** The maximum of each group. Together they are 100. */
  weights: {
    technologies: 45,
    experience: 25,
    role: 15,
    desirable: 10,
    conditions: 5,
  },

  // How much of its group each value gives, from 0 to 1.

  statuses: {
    met: 1,
    partial: 0.5,
    missing: 0,
  } satisfies Record<RequirementStatus, number>,

  /** By the target of the profile: a backend or full stack job. */
  roles: {
    backend: 1,
    fullstack: 1,
    frontend: 0.5,
    mobile: 0,
    devops: 0,
    data: 0,
    qa: 0,
    other: 0,
  } satisfies Record<JobRole, number>,

  /** Only for a job that does not ask for years. Null leaves the group out. */
  levels: {
    intern: 1,
    junior: 1,
    'semi-senior': 1,
    senior: 0.6,
    lead: 0.6,
    unknown: null,
  } satisfies Record<JobLevel, number | null>,

  /** The highest score that a job can have when the brake acts. */
  brakes: {
    'not-from-here': 45,
    'main-technology-missing': 45,
    'unpaid-internship': 45,
    'internship-pay-unknown': 45,
    'above-his-experience': 60,
    'no-technologies': 70,
  },

  /** From how many missing years a job is above his experience. */
  yearsShort: 2,

  /** The lowest score of each level. Under them it is `low`. */
  minimums: { apply: 75, try: 50 },
};
