/** `other` is any other condition, such as a shift or a driving licence. */
export const REQUIREMENT_KINDS = [
  'technology',
  'education',
  'language',
  'other',
] as const;

export type RequirementKind = (typeof REQUIREMENT_KINDS)[number];

export const REQUIREMENT_IMPORTANCES = ['required', 'desirable'] as const;

export type RequirementImportance = (typeof REQUIREMENT_IMPORTANCES)[number];

export const REQUIREMENT_STATUSES = ['met', 'partial', 'missing'] as const;

export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const JOB_ROLES = [
  'backend',
  'fullstack',
  'frontend',
  'mobile',
  'devops',
  'data',
  'qa',
  'other',
] as const;

export type JobRole = (typeof JOB_ROLES)[number];

export const JOB_LEVELS = [
  'intern',
  'junior',
  'semi-senior',
  'senior',
  'lead',
  'unknown',
] as const;

export type JobLevel = (typeof JOB_LEVELS)[number];

/** Alternatives such as "Java o C#" are one requirement. */
export interface JobRequirement {
  /** As the job says it. */
  text: string;
  kind: RequirementKind;
  importance: RequirementImportance;
  /** The job is about it. */
  isMain: boolean;
  status: RequirementStatus;
  /** What in the profile proves it. Empty when it is missing. */
  evidence: string;
}

/** What one job asks for, compared with the profile. It has no score. */
export interface JobReading {
  requirements: JobRequirement[];
  role: JobRole;
  level: JobLevel;
  /** Null when the job does not say it. */
  yearsRequired: number | null;
  /** Null when the job does not say it. It matters only in an internship. */
  isPaid: boolean | null;

  // The rest is for the candidate and does not change the score.

  /** One or two sentences in Spanish. */
  reason: string;
  warnings: string[];
  /** What to put first in the CV for this job. */
  cvHighlights: string[];
  /** The id of a case of the portfolio. */
  bestCase: string | null;
}
