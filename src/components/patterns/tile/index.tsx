import { useId, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { TREND } from '@/styles/look';
import light from './light.json';

/** Each layer's stops: where, how strong, and how far each channel is lit over the look's `spark` toward white. */
type Stop = [offset: number, opacity: number, lift?: [red: number, green: number, blue: number]];
const CHANNELS = ['r', 'g', 'b'];

/**
 * The light of now: the look's one spark, drawn in four layers at one size (48px across) and centred on the
 * point it marks. It marks the current value of a scale and nothing else: never a state, a control or a name.
 */
function Light({ className }: { className?: string }) {
  const id = useId().replace(/[^A-Za-z0-9_-]/g, '');
  return (
    <svg viewBox="-24 -24 48 48" width={48} height={48} aria-hidden data-light="now" className={className}>
      <defs>
        {light.layers.map((l) => (
          <radialGradient key={l.name} id={`${id}-${l.name}`}>
            {(l.stops as Stop[]).map(([at, opacity, lift]) => (
              <stop key={at} offset={at} stopOpacity={opacity} style={{ stopColor: lift ? `rgb(${CHANNELS.map((c, i) => `calc(var(--spark-${c}) + ${lift[i]})`).join(' ')})` : 'var(--spark)' }} />
            ))}
          </radialGradient>
        ))}
      </defs>
      <g className="light-lit">
        {light.layers.map((l) => <circle key={l.name} r={l.r} fill={`url(#${id}-${l.name})`} />)}
        <circle r={3} fill="none" className="light-heart" />
      </g>
    </svg>
  );
}

/**
 * The days as one line over a wash, for a look whose word `trend` is `line`: the same values, a smooth curve that never
 * passes a value it does not have, drawn to the scale's whole width. A day with no value parts the line.
 */
function TrendLine({ values, top, running }: { values: (number | null)[]; top: number; /** The last value is still being counted: the line to it is dashed, as the Trend chart draws a day in progress. */ running: boolean }) {
  const id = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const at = (v: number) => 98 - (top > 0 ? (Math.max(0, v) / top) * 94 : 0), n = (x: number) => Number(x.toFixed(2));
  const step = values.length > 1 ? 100 / (values.length - 1) : 100, curve = ([px, py]: number[], [x, y]: number[]) => { const m = n((px! + x!) / 2); return `C${m} ${n(py!)} ${m} ${n(y!)} ${n(x!)} ${n(y!)}`; };
  const points = values.map((v, i) => (v === null ? null : [values.length > 1 ? i * step : 100, at(v)])), today = running ? points.at(-1) : null, before = running ? points.at(-2) : null;
  const runs: number[][][] = [];
  (running ? points.slice(0, -1) : points).forEach((p, i) => { if (!p) return; if (!i || !points[i - 1]) runs.push([]); runs.at(-1)!.push(p); });
  const ends = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', vectorEffect: 'non-scaling-stroke' } as const;
  // A day with none beside it is a point: a line of no length draws nothing.
  const point = ([x, y]: number[]) => <path d={`M${n(x!)} ${n(y!)}h.01`} {...ends} strokeWidth={6} />;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden data-trend-line className="h-full w-full overflow-visible">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".18" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      {runs.map((run, i) => {
        if (run.length === 1) return before && today && run[0] === before ? null : <g key={i}>{point(run[0]!)}</g>;
        const d = `M${n(run[0]![0]!)} ${n(run[0]![1]!)}${run.slice(1).map((p, k) => curve(run[k]!, p)).join('')}`;
        return <g key={i}><path d={`${d}V100H${n(run[0]![0]!)}Z`} fill={`url(#${id})`} /><path d={d} {...ends} strokeWidth={2} strokeLinejoin="round" /></g>;
      })}
      {today && before ? (() => {
        const d = `M${n(before[0]!)} ${n(before[1]!)}${curve(before, today)}`;
        return <><path d={`${d}V100H${n(before[0]!)}Z`} fill={`url(#${id})`} /><path d={d} {...ends} strokeWidth={2} strokeDasharray="3 4" /></>;
      })() : today ? point(today) : null}
    </svg>
  );
}

export type TileScale = {
  /** One value a step, oldest first, the last being now; `null` or 0 is a dot on the baseline. */
  values: (number | null)[];
  /** The words under the scale: its start, its middle and its end. The end is now. */
  labels: [string, string, string];
  /** What one stroke is: "Revenue a day". */
  legend: string;
  /** The scale's one line, at its end: what now reads ("Today so far $26K"). */
  now?: ReactNode;
  /** The scale in a sentence, for a screen reader and an agent. */
  description: string;
};

/** One fact under the conclusion: a figure and what it counts ("$110K", "a day on average"). */
export type TileFact = { value: ReactNode; label: ReactNode };

/**
 * The Tile: what the product's overview opens on, and the only part drawn on the look's `tile`, the brand's pigment here. A kicker, the
 * conclusion in the product's one largest size, one sentence, at most two facts, and one scale of pen strokes with the
 * light on now and one line under it. Wide, the scale stands beside the words on their foot; narrow, under them.
 *
 * Its height is declared, so it is the same with a sentence as without one: a period that has no record to state keeps
 * the Tile as tall as one that has, and nothing under it moves when the period changes.
 *
 * A product has one, on the page it opens on; every other page leads with a card on paper.
 */
export function Tile({ kicker, conclusion, sentence, facts = [], scale, className }: {
  kicker: ReactNode;
  conclusion: ReactNode;
  sentence?: ReactNode;
  /** At most two; a third is a part of its own on the page. */
  facts?: TileFact[];
  scale?: TileScale;
  className?: string;
}) {
  const kickerId = useId();
  const top = scale ? Math.max(...scale.values.map((v) => v ?? 0), 0) : 0;
  return (
    <section data-tile aria-labelledby={kickerId} className={cn('@container min-w-0 rounded-xl bg-tile px-[calc(var(--card-pad)+1px)] py-5 text-on-tile desk:py-6', className)}>
      <div data-tile-grid className="grid min-w-0 gap-6 @3xl:min-h-43 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @3xl:gap-12">
        <div className="flex min-w-0 flex-col">
          <p id={kickerId} data-tile-kicker className="text-xs leading-4 font-medium">{kicker}</p>
          <p data-conclusion style={typeof conclusion === 'string' ? ({ '--figure-chars': conclusion.length } as CSSProperties) : undefined} className="t-hero t-num mt-2 text-on-tile desk:mt-1.5">{conclusion}</p>
          {sentence ? <p data-tile-sentence className="mt-2 text-base leading-6 font-medium text-balance desk:mt-1.5">{sentence}</p> : null}
          {facts.length ? (
            <dl data-tile-facts className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm leading-5 @3xl:mt-auto @3xl:pt-4">
              {facts.slice(0, 2).map((f, i) => (
                <div key={i} className="flex min-w-0 items-baseline gap-1.5">
                  {/* The term first in the markup, as a list of terms is read; the figure first where it is drawn. */}
                  <dt className="order-last min-w-0">{f.label}</dt>
                  <dd className="t-num font-figure whitespace-nowrap">{f.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        {scale ? (
          <div data-tile-scale className="flex min-w-0 flex-col @3xl:justify-end">
            <div role="img" aria-label={scale.description} data-tile-drawing className="flex h-24 items-end">
              {TREND === 'line' ? <TrendLine values={scale.values} top={top} running={Boolean(scale.now)} /> : scale.values.map((v, i) => {
                const now = i === scale.values.length - 1;
                const share = top > 0 && v ? Math.max(v / top, 0.05) : 0;
                return (
                  <span key={i} className="flex h-full min-w-0 flex-1 items-end justify-center">
                    <span
                      data-stroke={now ? 'now' : ''}
                      className={cn('relative block w-1 rounded-mark bg-tile-mark', !now && 'opacity-90', share === 0 && 'h-1')}
                      style={share === 0 ? undefined : { height: `${share * 100}%` }}
                    >
                      {now ? <Light className="absolute top-0 left-1/2 max-w-none -translate-x-1/2 -translate-y-1/2" /> : null}
                    </span>
                  </span>
                );
              })}
            </div>
            <p data-tile-axis className="mt-2 flex justify-between gap-4 text-xs leading-4">
              <span>{scale.labels[0]}</span>
              <span>{scale.labels[1]}</span>
              <span className="font-semibold">{scale.labels[2]}</span>
            </p>
            <p data-tile-legend className="mt-3 flex items-center gap-2 text-xs leading-5 @3xl:text-sm">
              <span aria-hidden className="block h-3 w-1 shrink-0 rounded-mark bg-tile-mark" />
              <span className="min-w-0 flex-1">{scale.legend}</span>
              {scale.now ? <span className="t-num shrink-0 font-figure">{scale.now}</span> : null}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
