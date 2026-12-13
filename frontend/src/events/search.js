/**
 * Turns the search form into an API path. Mirrors the backend's filter rules
 * (backend/src/validators/event.validator.js) so obvious mistakes never hit the server.
 * `q` searches the event name and the venue at once.
 */
export const EMPTY_FILTERS = { q: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };

const FILTER_ORDER = ['q', 'category', 'from', 'to', 'minPrice', 'maxPrice'];

const valueOf = (filters, key) => String(filters[key] ?? '').trim();

/** '/events' when nothing is filled in, otherwise '/events/search?...' with only the set filters. */
export function buildEventsPath(filters) {
  const params = new URLSearchParams();
  FILTER_ORDER.forEach((key) => {
    const value = valueOf(filters, key);
    if (value) params.append(key, value);
  });
  const query = params.toString();
  return query ? `/events/search?${query}` : '/events';
}

/** Whether any filter has a value (blank text does not count). */
export function hasFilters(filters) {
  return FILTER_ORDER.some((key) => valueOf(filters, key) !== '');
}

/** Whether two sets of filters would run the same search. */
export function sameFilters(a, b) {
  return FILTER_ORDER.every((key) => valueOf(a, key) === valueOf(b, key));
}

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validateFilters({ from, to, minPrice, maxPrice }) {
  const errors = {};
  if (from && to && to < from) errors.to = 'To must not be before from';
  if (minPrice !== '' && maxPrice !== '' && Number(maxPrice) < Number(minPrice)) {
    errors.maxPrice = 'Max price must not be below min price';
  }
  return errors;
}
