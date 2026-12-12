import { formatCategory, formatPrice, formatSeatsLeft, hasStarted } from './format';

describe('event formatting', () => {
  it('formats prices in rupees with two decimals, and 0 as Free', () => {
    expect(formatPrice(499.5)).toBe('₹499.50');
    expect(formatPrice(1250)).toBe('₹1,250.00');
    expect(formatPrice(0)).toBe('Free');
  });

  it('capitalises categories', () => {
    expect(formatCategory('theatre')).toBe('Theatre');
  });

  it('pluralises the seats left', () => {
    expect(formatSeatsLeft(42)).toBe('42 seats left');
    expect(formatSeatsLeft(1)).toBe('1 seat left');
    expect(formatSeatsLeft(0)).toBe('Sold out');
  });

  it('knows when an event has started', () => {
    const now = new Date('2030-01-01T12:00:00Z');
    expect(hasStarted({ startsAt: '2030-01-01T11:59:00Z' }, now)).toBe(true);
    expect(hasStarted({ startsAt: '2030-01-01T12:01:00Z' }, now)).toBe(false);
  });
});
