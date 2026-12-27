'use client';

import { Info } from 'lucide-react';
import { Specimen, State } from '@/system/specimen';
import { Button } from '@/components/ui/button';
import { DescribedTitle } from './described-title';
import { Tooltip, TOOLTIP_CONTENT } from '.';

/* The open state, drawn in place with the tooltip's own classes, so it can be compared without hovering. */
function Open({ children }: { children: React.ReactNode }) {
  return <div className={TOOLTIP_CONTENT}>{children}</div>;
}

export default function TooltipPreview() {
  return (
    <>
      <Specimen label="Open" note="The inverse of the page, so it reads as a point of focus.">
        <State label="One line"><Open>Copy request ID</Open></State>
        <State label="Explanation"><Open>95 of every 100 requests finished faster than this.</Open></State>
      </Specimen>
      <Specimen label="A part's description" note="Behind a part's title, in the same panel. A press opens it; hover and focus do not.">
        <State label="Rest"><h2 className="t-card"><DescribedTitle description="Every API call that reached the gateway.">Requests</DescribedTitle></h2></State>
        <State label="Pointer on it"><h2 className="t-card cursor-pointer underline underline-offset-2">Requests</h2></State>
        <State label="Open"><Open>Every API call that reached the gateway.</Open></State>
      </Specimen>
      <Specimen label="Live" note="Opens after 300ms on hover, at once on keyboard focus; Escape closes it. A trigger whose only job is the explanation takes toggle, and then a press or a tap opens it too: for touch, where nothing hovers, and only where no title can hold the words.">
        <Tooltip content="Share of requests answered with a 5xx or a 429." toggle>
          <button type="button" aria-label="What error rate counts" className="hit grid size-7 place-items-center rounded-full text-ink-3 hover:bg-fill-hover hover:text-ink-2">
            <Info className="size-4" />
          </button>
        </Tooltip>
        <Tooltip content="Export the current view as CSV" side="bottom">
          <Button>Export</Button>
        </Tooltip>
      </Specimen>
    </>
  );
}
