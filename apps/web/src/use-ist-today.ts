'use client';
import { useEffect, useState } from 'react';
import { istDayBounds } from '@gisik-nokma/domain';
import { istToday } from './ist-today';

/**
 * The IST day, injected into every timeline surface (the timeline code reads no clock; this hook is where the clock is read), and re-rendered at
 * IST midnight so the today line moves and open bars grow without a reload (D-W4-6).
 */
export function useIstToday(): string {
  const [day, setDay] = useState(() => istToday());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = (): void => {
      const now = new Date();
      const endsAt = Date.parse(istDayBounds(istToday(() => now)).endUtc);
      timer = setTimeout(() => {
        setDay(istToday());
        arm();
      }, Math.max(1_000, endsAt - now.getTime() + 50));
    };
    arm();
    return () => clearTimeout(timer);
  }, []);
  return day;
}
