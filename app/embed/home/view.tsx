'use client';

import { Row, Stack } from '@/components/base/shell';
import { useSurface } from '@/components/base/surface';
import { Meridian } from '@/components/charts/meridian';
import { EmbedFrame } from '@/components/patterns/embed-frame';
import { Freshness } from '@/components/patterns/freshness';
import { HomeBody, RevenueCard, ShareHome, companyTiles, isEmpty, meridianDates } from '@/views/home';
import type { HomeData } from '@/logic/home-context';
import { PERIOD_LABEL } from '@/lib/period';

/**
 * Inline: the revenue card and the three tiles under it. Fullscreen: the console's Home, its six parts, opening on the
 * revenue card where the console opens on the Tile. Both share the same context. Both state the
 * period's record on the revenue card: the frame above them names the view and its period, and the Tile, which says the
 * record on the console, is not drawn here.
 */
export function EmbedHome(p: HomeData) {
  const s = useSurface();
  return (
    <EmbedFrame
      title={`Home · ${PERIOD_LABEL[p.period]}`}
      meta={<Freshness updatedAt={new Date(p.updatedAt)} now={new Date(p.now)} />}
      consolePath={`/?period=${p.period}${p.day ? `&day=${p.day}` : ''}`}
    >
      {/* The empty state's API-keys link is withheld here: a host frame is not the place to send someone into the console,
          and the embed cannot ask whether this viewer may read the keys — a Viewer it sent there would land on the
          refusal. The frame's own consolePath is the way back. */}
      {s.mode === 'fullscreen' || isEmpty(p) ? <HomeBody {...p} lead={<RevenueCard data={p} dates={meridianDates(p)} finding={p.record} />} canOpenKeys={false} /> : <Inline {...p} />}
    </EmbedFrame>
  );
}

/** The page's leading part, as narrow as a reply: the revenue card, then its three tiles, one column under 48rem. */
function Inline(p: HomeData) {
  const dates = meridianDates(p);
  return (
    <Meridian dates={dates} day={p.day}>
      <ShareHome data={p} />
      <Stack className="gap-3">
        {/* The record without its amount: the figure over it already says it, and a card says a number once. */}
        <RevenueCard data={p} dates={dates} finding={p.record?.replace(/: \S+?(?=, |$)/, '')} inline />
        {/* In a card the three figures are one line each, a name and its figure (the family's rule 149): what stands under
            each on the page is a press away, in Expand and in the console. */}
        <Row split="tiles" className="gap-3 max-md:[&>.card]:!min-h-0 max-md:[&>.card]:!py-2 max-md:[&_[data-tile-line]]:!hidden">
          {companyTiles(p)}
        </Row>
      </Stack>
    </Meridian>
  );
}
