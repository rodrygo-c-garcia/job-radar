/** Companies that publish their openings on their own evaluar.com subdomain. */
export const EVALUAR_COMPANIES = [
  'bancoganadero',
  'bancoeconomico',
  'nexocorp',
  'bancounion',
  'bnb',
  'embol',
  'grupokantutani',
  'bcpbolivia',
  'ypfbrefinacion',
  'bagobolivia',
  'proesa',
  // Banco Mercantil Santa Cruz, which uses this name.
  'postulate',
  'bancosol',
  'bancobisa',
  'bancofie',
  'tiendas3b',
  'sofia',
  'unifranz',
] as const;

export type EvaluarCompany = (typeof EVALUAR_COMPANIES)[number];

/** Country of every company above, as an ISO 3166-1 alpha-2 code. */
export const EVALUAR_COUNTRY = 'BO';
