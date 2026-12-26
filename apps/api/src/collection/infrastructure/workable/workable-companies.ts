/** A company that publishes its jobs on Workable. */
export interface WorkableCompany {
  /** Its name in the address of its page. */
  account: string;
  /** ISO 3166-1 alpha-2 code, for a job that names no country. */
  country: string;
}

export const WORKABLE_COMPANIES: readonly WorkableCompany[] = [
  { account: 'jalasoft', country: 'BO' },
];
