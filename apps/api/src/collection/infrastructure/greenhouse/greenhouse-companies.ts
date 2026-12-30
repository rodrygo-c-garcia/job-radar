/** A company that publishes its jobs on Greenhouse. */
export interface GreenhouseCompany {
  /** Its name in the address of its page. */
  account: string;
  /** For people. */
  name: string;
  /** ISO 3166-1 alpha-2 code, for a job that names no country. */
  country: string;
  /**
   * Only for a company of several countries, whose jobs have to be in Spanish:
   * the code of each of its cities that it publishes without a country, in lower
   * case and without accents.
   */
  citiesAbroad?: Readonly<Record<string, string>>;
}

export const GREENHOUSE_COMPANIES: readonly GreenhouseCompany[] = [
  { account: 'duckworksmillworksolutions', name: 'DuckWorks', country: 'BO' },
  {
    account: 'encora10',
    name: 'Encora',
    // Its cities of the United States come with their state.
    country: 'US',
    citiesAbroad: {
      bangalore: 'IN',
      bogota: 'CO',
      cali: 'CO',
      campinas: 'BR',
      chennai: 'IN',
      heredia: 'CR',
      'kuala lumpur': 'MY',
      lima: 'PE',
      manila: 'PH',
    },
  },
];
