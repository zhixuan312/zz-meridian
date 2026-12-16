import { Suspense } from 'react';
import { connection } from 'next/server';
import { refusal } from '@/app.config';
import { SampleFooter } from '@/views/sample-footer';
import { Standalone } from '@/views/standalone';
import { AddressPlace, MissingAddress, RootMissing, WayBack } from '@/views/not-found-address';
import { NOT_FOUND } from '@/views/not-found';
import { withheldEntries } from '@/data/access';

export const metadata = { title: NOT_FOUND.title };

/**
 * The address and the ways back under `refusal: 'absent'`: the server read stays request-time, because the walk-back
 * steps past every page the person may not open and that list must not be sent to the browser for it to filter. The
 * address is read only once the request is known, so a prerendered screen never names /_not-found instead of the
 * address asked for.
 */
async function Address() {
  await connection();
  const withheld = await withheldEntries();
  return (
    <>
      <div className="mt-8 max-w-[46ch] rounded-md border border-line bg-surface-sunk px-4 py-3.5"><MissingAddress size="quiet" withheld={withheld} /></div>
      <div className="mt-9 flex flex-wrap gap-3 max-sm:[&>*]:w-full"><WayBack withheld={withheld} /></div>
    </>
  );
}

/**
 * Any address that leads nowhere outside the console: say so plainly, show the address, offer the nearest way back.
 *
 * Under `refusal: 'explain'` the address is resolved in the browser behind `RootMissing`, so this screen reads nothing
 * from the request and every route stays prerenderable. Under `refusal: 'absent'` it streams the server read as before.
 * The root footer drops the services' state: that read would keep every route renderable only at request time.
 */
export default function NotFound() {
  return (
    <Standalone missing kicker={NOT_FOUND.kicker} sentence={NOT_FOUND.sentence} lead={NOT_FOUND.lead} footer={<SampleFooter services={async () => null} />}>
      {refusal === 'absent' ? (
        <Suspense fallback={<AddressPlace />}>
          <Address />
        </Suspense>
      ) : (
        <RootMissing />
      )}
    </Standalone>
  );
}
