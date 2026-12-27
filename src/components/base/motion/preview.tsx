'use client';

import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Specimen, State } from '@/system/specimen';

/** The look's one curve, which its three names all hold. */
const CURVE = [0.2, 0.7, 0.2, 1];
const CURVES = [
  { name: 'ease-out', use: 'Everything that arrives' },
  { name: 'ease-in-out', use: 'Moving while visible' },
  { name: 'ease-spring', use: 'The rail\'s marker, a switch\'s thumb' },
];
const DURS = [
  { name: 'dur-press', ms: 100, use: 'A control giving under the pointer' },
  { name: 'dur-exit', ms: 140, use: 'A menu, a dialog or a scrim leaving' },
  { name: 'dur-hover', ms: 160, use: 'Colour and outline changes' },
  { name: 'dur-exit-sheet', ms: 200, use: 'The Atlas\'s drawer leaving' },
  { name: 'dur-enter', ms: 240, use: 'Overlays, rows, sliding indicators' },
  { name: 'dur-grow', ms: 960, use: 'Bars growing, lines drawing' },
];

function Curve({ v }: { v: number[] }) {
  const [x1, y1, x2, y2] = v;
  const P = (x: number, y: number) => `${8 + x * 104},${112 - y * 88}`;
  return (
    <svg viewBox="0 0 120 128" className="h-32 w-30 overflow-visible">
      <path d={`M${P(0, 0)} L${P(1, 0)} M${P(0, 0)} L${P(0, 1)}`} stroke="var(--chart-axis)" fill="none" />
      <path d={`M${P(0, 0)} L${P(x1, y1)} M${P(1, 1)} L${P(x2, y2)}`} stroke="var(--ink-3)" strokeDasharray="2 3" fill="none" />
      <path d={`M${P(0, 0)} C${P(x1, y1)} ${P(x2, y2)} ${P(1, 1)}`} stroke="var(--accent)" strokeWidth={2} fill="none" />
    </svg>
  );
}

export default function MotionPreview() {
  const [run, setRun] = useState(0);
  return (
    <>
      <Specimen label="Arrive" note="Data landing: rows rise in reading order, 45ms apart; bars grow from their baseline. Press replay to watch it.">
        <div className="flex w-full flex-col gap-3">
          <Button size="sm" icon={<RotateCw />} onClick={() => setRun((r) => r + 1)} className="self-start">Replay</Button>
          <div key={run} className="arrive grid w-full grid-cols-4 gap-3">
            {[0.82, 0.56, 0.94, 0.38].map((h, i) => (
              <div key={i} className="flex h-28 items-end rounded-lg border border-line bg-surface p-3">
                <div className="grow-y w-full rounded-xs bg-accent" style={{ height: `${h * 100}%`, ['--i' as string]: i }} />
              </div>
            ))}
          </div>
        </div>
      </Specimen>
      <Specimen label="Answer" note="A control acknowledges you: pressed, it goes down 1px, with no scale and no bounce; a link changes its colour.">
        <State label="Press it and hold"><Button variant="primary">Rotate key</Button></State>
        {/* `.link` is a link inside a sentence — that is the whole of it, and the reason it is exempt from the 44px
            touch rule. Shown bare in this flex row it blockifies, loses both the exemption and the box-link hit area,
            and stands for a control it is not. A box link is `.link inline-flex`, as the Atlas's own links are. */}
        <State label="Point at the link"><p className="text-sm">Read about <a href="#motion" className="link">every endpoint</a> in full.</p></State>
      </Specimen>
      <Specimen label="Float" note="Menus drop 4px into place; dialogs rise 10px and toasts 12px; each fades in over dur-enter and leaves faster than it came.">
        <div key={run} className="float-in rounded-lg bg-surface-raised px-4 py-3 text-sm shadow-overlay">Key rotated</div>
      </Specimen>
      <Specimen label="Durations">
        <div className="flex w-full flex-col gap-3">
          {DURS.map((d) => (
            <div key={d.name} className="grid grid-cols-[7rem_1fr] items-center gap-4 sm:grid-cols-[7rem_1fr_14rem]">
              <code className="t-mono text-ink-2">{d.name}</code>
              <div className="h-1.5 rounded-full bg-fill-track"><div className="h-full rounded-full bg-accent" style={{ width: `${(d.ms / 960) * 100}%` }} /></div>
              <span className="t-caption max-sm:col-span-2">{d.ms}ms · {d.use}</span>
            </div>
          ))}
        </div>
      </Specimen>
      <Specimen label="Curves" note="Three names, one curve in this look: fast, then settling, and past nothing. They stay three because a look may give each its own.">
        {CURVES.map((c) => (
          <State key={c.name} label={`${c.name} · ${c.use}`}><Curve v={CURVE} /></State>
        ))}
      </Specimen>
      <Specimen label="Loops" note="Two things loop, and only two, each while something waits: a spinner's ring and a live dot's pulse.">
        <State label="spin · a ring while it waits"><span className="spin block size-4 rounded-full border-2 border-current border-r-transparent" /></State>
        <State label="pulse · a fresh dot"><span className="pulse block size-2 rounded-full bg-positive" /></State>
      </Specimen>
      <Specimen label="Reduced motion" note="Every duration and delay collapses; arrivals show their final state outright; both loops stop.">
        <p className="t-small max-w-[60ch] text-ink-2">Nothing in Meridian moves to decorate. If motion does not explain a change, it is cut.</p>
      </Specimen>
    </>
  );
}
