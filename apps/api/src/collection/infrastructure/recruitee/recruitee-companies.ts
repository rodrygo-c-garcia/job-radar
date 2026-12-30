/** A company that publishes its jobs on Recruitee. */
export interface RecruiteeCompany {
  /** Its name in the address of its page. */
  account: string;
  /**
   * ISO 3166-1 alpha-2 code. Null for a company of several countries, whose jobs
   * have to be in Spanish.
   */
  country: string | null;
}

export const RECRUITEE_COMPANIES: readonly RecruiteeCompany[] = [
  { account: 'joinready', country: null },
];
