/**
 * Turns the search form into an API path. Mirrors the backend's filter rules
 * (backend/src/validators/event.validator.js) so obvious mistakes never hit the server.
 */
export const EMPTY_FILTERS = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };

const FILTER_ORDER = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'];

/** '/events' when nothing is filled in, otherwise '/events/search?...' with only the set filters. */
export function buildEventsPath(filters) {
  const params = new URLSearchParams();
  FILTER_ORDER.forEach((key) => {
    const value = String(filters[key] ?? '').trim();
    if (value) params.append(key, value);
  });
  const query = params.toString();
  return query ? `/events/search?${query}` : '/events';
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
