/** A company that publishes its jobs on Greenhouse. */
export interface GreenhouseCompany {
  /** Its name in the address of its page. */
  account: string;
  /** For people. */
  name: string;
  /** ISO 3166-1 alpha-2 code, for a job that names no country. */
  country: string;
}

export const GREENHOUSE_COMPANIES: readonly GreenhouseCompany[] = [
  { account: 'duckworksmillworksolutions', name: 'DuckWorks', country: 'BO' },
];
