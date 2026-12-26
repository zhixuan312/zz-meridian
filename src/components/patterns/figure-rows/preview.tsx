'use client';

import { MetricTile } from '@/components/patterns/metric-tile';
import { Specimen, State } from '@/system/specimen';
import { FigureRows } from '.';

export default function FigureRowsPreview() {
  return (
    <>
      <Specimen label="A group" note="Each row is a Metric tile: its change, or a note, is the row's line." className="items-start">
        <State label="A change, a note and a word for the figure" className="w-full max-w-90">
          <FigureRows title="Running it">
            <MetricTile label="Requests" value={2_943_120} delta={0.057} format="compact" />
            <MetricTile label="Services operational" value="6 of 7" note="1 degraded" />
            <MetricTile label="Compute in use" value={0.64} format="percent" note="The fullest is us-east, at 81%" />
          </FigureRows>
        </State>
        <State label="Definitions: a press on a name shows what it counts" className="w-full max-w-90">
          <FigureRows title="The company, last 30 days">
            <MetricTile label="Customers" hint="Every customer on the books." value={320} note="296 active · 14 on trial · 10 past due" />
            <MetricTile label="Tokens served" hint="Input and output tokens of every request." value={8_420_000_000} format="compact" note="In 2.9M requests" />
          </FigureRows>
        </State>
      </Specimen>
      <Specimen label="States" className="items-start">
        <State label="A figure that could not be read, and nothing to compare" className="w-full max-w-90">
          <FigureRows title="Running it">
            <MetricTile label="Compute cost" value="—" note="Could not be read" />
            <MetricTile label="Webhooks delivered" value={21_070} delta={null} format="compact" />
          </FigureRows>
        </State>
        <State label="A finding, on a third line" className="w-full max-w-90">
          <FigureRows title="Traffic">
            <MetricTile label="Error rate" value={0.009} delta={0.13} intent="down" format="percent" finding={{ text: '2.7× usual on 21 and 22 Sept', tone: 'warning' }} />
            <MetricTile label="Latency p95" value={294} delta={-0.014} intent="down" format="duration" />
          </FigureRows>
        </State>
        <State label="A narrow column: a long note takes a second line" className="w-full max-w-60">
          <FigureRows title="The company">
            <MetricTile label="Customers" value={320} note="296 active · 14 on trial · 10 past due" />
            <MetricTile label="Gross margin" value={0.712} format="percent" note="Up 0.3 points vs previous period" />
          </FigureRows>
        </State>
      </Specimen>
    </>
  );
}
