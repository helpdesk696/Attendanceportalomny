import { useEffect, useState } from 'react';
import { formatDubaiDate, formatDubaiTime } from '../lib/time';

export function useDubaiClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return {
    time: formatDubaiTime(now),
    date: formatDubaiDate(now),
  };
}
