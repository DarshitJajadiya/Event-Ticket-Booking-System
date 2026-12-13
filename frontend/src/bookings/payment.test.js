import { formatCountdown, validateUpiId, validateUtr } from './payment';

describe('validateUpiId', () => {
  it.each(['asha@okaxis', 'asha.patel-1_x@ybl', ' Asha@OKAXIS '])('accepts %s', (upiId) => {
    expect(validateUpiId(upiId)).toBe('');
  });

  it.each(['', 'asha', '@okaxis', 'a@okaxis', 'asha@ok4xis', 'asha patel@okaxis', `${'a'.repeat(250)}@okaxis`])(
    'rejects "%s"',
    (upiId) => {
      expect(validateUpiId(upiId)).toBe('Enter a valid UPI ID, like name@bank');
    },
  );
});

describe('validateUtr', () => {
  it.each(['412345678901', 'T2412ABC9XYZ', ' 12345678 '])('accepts %s', (utr) => {
    expect(validateUtr(utr)).toBe('');
  });

  it.each(['', '1234567', '1'.repeat(36), '4123-4567-8901'])('rejects "%s"', (utr) => {
    expect(validateUtr(utr)).toBe('Enter the UTR or transaction ID: 8 to 35 letters or digits');
  });
});

describe('formatCountdown', () => {
  it.each([
    [600000, '10:00'],
    [59000, '0:59'],
    [61500, '1:02'],
    [0, '0:00'],
    [-5000, '0:00'],
  ])('shows %i ms as %s, rounding up to the second', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});
