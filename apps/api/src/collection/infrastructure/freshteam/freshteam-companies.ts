/** A company that publishes its jobs on its own freshteam.com subdomain. */
export interface FreshteamCompany {
  /** The name of its subdomain. */
  account: string;
  name: string;
  /** ISO 3166-1 alpha-2 code, for a job that names no country. */
  country: string;
}

export const FRESHTEAM_COMPANIES: readonly FreshteamCompany[] = [
  { account: 'tugerente', name: 'tuGerente', country: 'BO' },
];
