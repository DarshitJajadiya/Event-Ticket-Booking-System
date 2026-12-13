import { act, renderHook } from '@testing-library/react';
import { useCountdown } from './useCountdown';

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T10:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts down to the deadline once a second, and stops at zero', () => {
    const { result } = renderHook(() => useCountdown('2026-12-13T10:00:02.000Z'));
    expect(result.current).toBe(2000);

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(1000);

    act(() => vi.advanceTimersByTime(5000));
    expect(result.current).toBe(0);
  });

  it('is zero for a deadline that has passed, and for no deadline', () => {
    expect(renderHook(() => useCountdown('2026-12-13T09:59:00.000Z')).result.current).toBe(0);
    expect(renderHook(() => useCountdown(null)).result.current).toBe(0);
  });
});
