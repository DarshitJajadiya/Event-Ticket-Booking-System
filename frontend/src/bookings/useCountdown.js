import { useEffect, useState } from 'react';

/**
 * Milliseconds left until `deadline` (an ISO string), updated every second and
 * never below zero. Zero when there is no deadline.
 */
export function useCountdown(deadline) {
  const target = deadline ? new Date(deadline).getTime() : 0;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (target <= Date.now()) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= target) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [target]);

  return Math.max(0, target - now);
}
