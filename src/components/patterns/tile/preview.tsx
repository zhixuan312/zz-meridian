'use client';

import { Specimen, State } from '@/system/specimen';
import { Tile, type TileFact, type TileScale } from '.';

const VALUES = [6900, 7200, 8100, 8600, 9400, 9100, 4300, 3900, 8800, 9600, 10200, 9900, 10800, 5100, 4600, 9800, 10900, 11400, 11100, 12300, 5900, 5400, 10800, 11900, 12600, 12100, 13200, 6400, 6100, 12800, 4100];

const SCALE: TileScale = {
  values: VALUES,
  labels: ['27 Aug', '12 Sept', 'Today'],
  legend: 'Revenue a day',
  now: 'Today so far $4.1K',
  description: 'Revenue a day, 27 August to today: $269K in all',
};

const FACTS: TileFact[] = [
  { value: '+6.2%', label: 'on the period before' },
  { value: '$9.0K', label: 'a day on average' },
];

export default function TilePreview() {
  return (
    <>
      <Specimen wide stack label="Wide" note="From 48rem of the Tile's own width the scale stands beside the words, on their foot.">
        <State label="Kicker, conclusion, sentence, two facts and the scale" className="w-full">
          <Tile className="w-full" kicker="Revenue · last 30 days" conclusion="$269K" sentence="22 Sept was the best day yet." facts={FACTS} scale={SCALE} />
        </State>
        <State label="No sentence and one fact: the height holds" className="w-full">
          <Tile className="w-full" kicker="Revenue · last 30 days" conclusion="$269K" facts={FACTS.slice(1)} scale={SCALE} />
        </State>
        <State label="No scale" className="w-full">
          <Tile className="w-full" kicker="Revenue · last 30 days" conclusion="$269K" sentence="Up 6.2% on the 30 days before." facts={FACTS} />
        </State>
      </Specimen>
      <Specimen label="Narrow" note="Under 48rem the scale stands under the words." className="items-start">
        <State label="The whole Tile" className="w-full max-w-90">
          <Tile className="w-full" kicker="Revenue · last 30 days" conclusion="$269K" sentence="22 Sept was the best day yet." facts={FACTS} scale={SCALE} />
        </State>
        <State label="The words alone: no facts, no scale" className="w-full max-w-90">
          <Tile className="w-full" kicker="Revenue · last 30 days" conclusion="$269K" sentence="About $9.0K a day." />
        </State>
      </Specimen>
      <Specimen label="The scale" note="The last stroke is now and carries the light." className="items-start">
        <State label="Days with nothing are dots on the baseline; no line for now" className="w-full max-w-90">
          <Tile
            className="w-full"
            kicker="Revenue · last 7 days"
            conclusion="$31K"
            scale={{ values: [8200, 0, 9100, null, 7600, 300, 6100], labels: ['20 Sept', '23 Sept', '26 Sept'], legend: 'Revenue a day', description: 'Revenue a day, 20 to 26 September: $31K in all, with nothing on 21 and 23 September' }}
          />
        </State>
        <State label="Every value nothing" className="w-full max-w-90">
          <Tile
            className="w-full"
            kicker="Revenue · last 7 days"
            conclusion="$0"
            scale={{ values: [0, 0, 0, 0, 0, 0, 0], labels: ['20 Sept', '23 Sept', 'Today'], legend: 'Revenue a day', now: 'Today so far $0', description: 'Revenue a day, 20 September to today: nothing yet' }}
          />
        </State>
      </Specimen>
    </>
  );
}
