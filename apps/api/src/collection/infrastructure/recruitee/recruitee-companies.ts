/** A company that publishes its jobs on Recruitee. */
export interface RecruiteeCompany {
  /** Its name in the address of its page. */
  account: string;
  /**
   * ISO 3166-1 alpha-2 code. Null for a company of several countries, whose jobs
   * have to be in Spanish.
   */
  country: string | null;
  /**
   * Whether the places of a remote job are all the countries that can take it.
   * Without it only Bolivia is believed, when it is one of them.
   */
  namesEveryCountry?: boolean;
}

export const RECRUITEE_COMPANIES: readonly RecruiteeCompany[] = [
  { account: 'joinready', country: null },
  // Rekluti, which publishes for each job up to 13 countries.
  { account: 'easyapplyrekluti', country: null, namesEveryCountry: true },
];
