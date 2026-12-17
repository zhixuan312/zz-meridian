import { PageFrame } from '@/components/base/shell';
import { Card } from '@/components/ui/card';
import { MissingAddress, WayBack } from '@/views/not-found-address';
import { NOT_FOUND } from '@/views/not-found';

/**
 * A console address that leads nowhere, said in place so the rail stays where it was. The address itself is the
 * protagonist, walked back to the nearest page that exists, and that page is the first way back.
 *
 * A record page renders this itself when its ID is missing rather than throwing notFound(): thrown inside the
 * dashboard's loading boundary, notFound() is rendered only once the JavaScript arrives, which on a slow phone pushed
 * the largest paint past 2.5s.
 *
 * `gate` renders it too, for an address the person may not open when the product's `refusal` is `absent`, with the
 * entries they may not open as `withheld`: the walk-back steps past them, so the answer is the one an address that
 * names nothing gets. `data-missing-page` is what `node scripts/rail.ts --as` looks for on such an address, and what every
 * browser suite reads to tell a missing record from the route it asked for (`scripts/lib/answered.ts`).
 */
export function MissingPage({ withheld }: { withheld?: readonly string[] }) {
  return (
    <PageFrame kicker={NOT_FOUND.kicker} title={NOT_FOUND.sentence.replace(/\.$/, '')} description={NOT_FOUND.lead} named={false}>
      <Card data-missing-page="" className="arrive gap-8 p-(--card-pad)">
        <MissingAddress withheld={withheld} />
        <div className="flex flex-wrap gap-2.5 max-sm:[&>*]:w-full"><WayBack size="md" search withheld={withheld} /></div>
      </Card>
    </PageFrame>
  );
}
