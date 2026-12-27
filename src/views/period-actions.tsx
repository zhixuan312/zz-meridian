'use client';

import { useSyncExternalStore } from 'react';
import { PeriodSelect } from '@/components/patterns/period-select';
import { DEFAULT_PERIOD, parsePeriod, periodShown, type Period } from '@/lib/period';

/** No period: the control draws its options and raises none. */
const NONE = '' as Period;
const never = () => () => {};
/** The period this page shows, as far as the browser knows before the page answers: the address's, else the option
 *  just pressed here, else the default. */
const here = (): Period => {
  const named = new URLSearchParams(location.search).get('period');
  return named !== null ? parsePeriod(named) : (periodShown.get(location.pathname) as Period | null) ?? DEFAULT_PERIOD;
};

/**
 * Where a page's period control stands while it is on its way, Home's, Revenue's and Usage's: the control itself, drawn
 * at once with the rest of the head and out of reach. In the browser it raises the period the page is about to show
 * (the address's, or where it names none the option just pressed), so no option is dropped and picked up again; on the server, which does
 * not know the address here, it raises none. The row is as wide, and wraps where it will, before the real one arrives
 * as after. The wrapper draws no box (`contents`), so the control is the row's item, as the real one is.
 */
export function PeriodRoom() {
  const value = useSyncExternalStore(never, here, () => NONE);
  return (
    <div aria-hidden inert className="contents">
      <PeriodSelect value={value} onChange={() => {}} />
    </div>
  );
}
