// The shape of the API that the panel uses.

export interface CandidateJob {
  role: string;
  company: string;
  dates: string;
}

export interface CandidateCase {
  id: string;
  name: string;
  year: string;
  status: string;
  summary: string;
  stack: string[];
  /** Not done yet. */
  planned: string[];
}

/** Exactly what is sent to the AI, or a part of it. */
export interface CandidateProfile {
  target: string;
  yearsOfExperience: number;
  degree: string;
  cities: string[];
  modalities: string[];
  strong: string[];
  domain: string[];
  alsoUsed: string[];
  familiarOnly: string[];
  notConfirmed: string[];
  limits: string[];
  languages: { spanish: string; english: string };
  experience: CandidateJob[];
  /** The ones of the CV. They can repeat the lists above. */
  skills: { label: string; names: string[] }[];
  cases: CandidateCase[];
}
