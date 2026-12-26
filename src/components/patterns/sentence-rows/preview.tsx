'use client';

import { Plane, Specimen, State } from '@/system/specimen';
import { SentenceRows, type SentenceRow } from '.';

const FACTS: SentenceRow[] = [
  { key: 'busiest', label: 'Record', text: 'The busiest day was 1 Oct, with 128K requests' },
  { key: 'total', label: 'Total', text: 'Revenue passed $1M for the year on 18 Sept' },
  { key: 'first', label: 'First', text: 'The first day with no failed request was 4 Sept' },
];
const PLAIN: SentenceRow[] = FACTS.map(({ key, text }) => ({ key, text }));
const LONG: SentenceRow[] = [
  { key: 'renewal', text: 'Northwind Labs renews on 2 Oct, and its requests this week are a third lower than the week before, after the incident of 21 and 22 Sept' },
  { key: 'release', text: <a href="/releases" title="Release 4.2 reached every region on 24 Sept" className="row-link hover:text-accent-ink">Release 4.2 reached every region on 24 Sept</a> },
];

export default function SentenceRowsPreview() {
  return (
    <>
      <Specimen label="Default" note="One line a row in a wide list." stack>
        <State label="With labels" className="w-full"><Plane on="surface"><SentenceRows rows={FACTS} /></Plane></State>
        <State label="Without labels" className="w-full"><Plane on="surface"><SentenceRows rows={PLAIN} /></Plane></State>
        <State label="One row: no hairline" className="w-full"><Plane on="surface"><SentenceRows rows={FACTS.slice(0, 1)} /></Plane></State>
      </Specimen>
      <Specimen label="Narrow" note="For one column of three: every row is two lines high, and a longer sentence is cut at the second." className="items-start">
        <State label="A long sentence, cut, and a linked one" className="w-full max-w-72"><Plane on="surface"><SentenceRows narrow rows={LONG} /></Plane></State>
        <State label="Short sentences keep the height" className="w-full max-w-72"><Plane on="surface"><SentenceRows narrow rows={PLAIN} /></Plane></State>
      </Specimen>
      <Specimen label="A long sentence, default" note="It wraps, and its row grows." className="items-start">
        <State label="In a narrow column without narrow" className="w-full max-w-72"><Plane on="surface"><SentenceRows rows={LONG} /></Plane></State>
      </Specimen>
    </>
  );
}
