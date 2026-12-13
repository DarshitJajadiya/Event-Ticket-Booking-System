/**
 * Shared classes for the admin tables. On phones each row becomes a card and
 * every cell labels itself from its data-label; from md up it is a normal
 * table. One DOM for both, so nothing is rendered twice.
 */
export const table =
  'block w-full md:table md:overflow-hidden md:rounded-2xl md:border md:border-slate-200 md:bg-white md:shadow-sm';

export const thead =
  'hidden bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-header-group';

export const tbody = 'block space-y-4 md:table-row-group md:space-y-0 md:divide-y md:divide-slate-100';

export const row =
  'block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:table-row md:rounded-none md:border-0 md:p-0 md:shadow-none';

export const cell =
  'flex items-start justify-between gap-4 py-1 text-sm before:font-medium before:text-slate-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:align-middle md:before:content-none';
