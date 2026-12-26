/** The values of `estado` in the URL. The first one is the default. */
export const STATUS_FILTERS = [
  { value: 'abiertas', name: 'Abiertas', status: 'open' },
  { value: 'cerradas', name: 'Cerradas', status: 'closed' },
  { value: 'todas', name: 'Todas', status: 'all' },
] as const;

export type StatusFilter = (typeof STATUS_FILTERS)[number];

export function readStatusFilter(value: string | undefined): StatusFilter {
  return (
    STATUS_FILTERS.find((filter) => filter.value === value) ?? STATUS_FILTERS[0]
  );
}
