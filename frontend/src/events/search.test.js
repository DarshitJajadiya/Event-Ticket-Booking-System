import { EMPTY_FILTERS, buildEventsPath, hasFilters, sameFilters, validateFilters } from './search';

const filters = (overrides) => ({ ...EMPTY_FILTERS, ...overrides });

describe('buildEventsPath', () => {
  it('lists every upcoming event when nothing is filled in', () => {
    expect(buildEventsPath(EMPTY_FILTERS)).toBe('/events');
    expect(buildEventsPath(filters({ q: '   ' }))).toBe('/events');
  });

  it('sends the event-or-venue search as q, trimmed', () => {
    expect(buildEventsPath(filters({ q: '  city arena ' }))).toBe('/events/search?q=city+arena');
  });

  it('sends only the filters that are set, in a fixed order', () => {
    expect(buildEventsPath(filters({ maxPrice: '600', q: 'rock', category: 'concert', from: '2031-03-01' }))).toBe(
      '/events/search?q=rock&category=concert&from=2031-03-01&maxPrice=600',
    );
  });
});

describe('hasFilters', () => {
  it('is false when every field is blank', () => {
    expect(hasFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasFilters(filters({ q: '  ' }))).toBe(false);
  });

  it('is true when any field has a value', () => {
    expect(hasFilters(filters({ minPrice: '0' }))).toBe(true);
    expect(hasFilters(filters({ category: 'sports' }))).toBe(true);
  });
});

describe('sameFilters', () => {
  it('ignores surrounding spaces, which the search ignores too', () => {
    expect(sameFilters(filters({ q: 'rock ' }), filters({ q: 'rock' }))).toBe(true);
  });

  it('notices any changed field', () => {
    expect(sameFilters(filters({ q: 'rock' }), filters({ q: 'rock', to: '2031-03-31' }))).toBe(false);
  });
});

describe('validateFilters', () => {
  it('rejects a To date before the From date', () => {
    expect(validateFilters(filters({ from: '2031-03-10', to: '2031-03-01' }))).toEqual({ to: 'To must not be before from' });
  });

  it('rejects a max price below the min price', () => {
    expect(validateFilters(filters({ minPrice: '500', maxPrice: '100' }))).toEqual({
      maxPrice: 'Max price must not be below min price',
    });
  });

  it('accepts a valid set of filters', () => {
    expect(validateFilters(filters({ from: '2031-03-01', to: '2031-03-01', minPrice: '0', maxPrice: '0' }))).toEqual({});
  });
});
