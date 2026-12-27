'use client';

import { app } from '@/app.config';
import { Specimen, State } from '@/system/specimen';
import { Lockup } from '.';

export default function LockupPreview() {
  return (
    <>
      {(['dark', 'light'] as const).map((t) => (
        <Specimen key={t} label={t === 'dark' ? 'On the dark ground' : 'On the light ground'}>
          {/* `text-ink` is load-bearing: `data-theme` redefines the variables in this scope, but `color` was resolved on
              `body` from the page's own theme. */}
          <div data-theme={t} className="flex w-full flex-wrap items-end gap-8 rounded-xl border border-line bg-ground p-6 text-ink">
            <State label="The name alone, centred on the tile"><Lockup /></State>
            <State label="With the workspace under it, as in the side bar"><Lockup line={app.workspace} /></State>
            <State label="28px, for a narrow head"><Lockup size={28} line={app.workspace} /></State>
            <State label="A name the alphabet cannot draw, set as text with its descenders whole"><Lockup name="Supply Ops 2" line={app.workspace} /></State>
            <State label="A long line, cut to the room there is">
              <span className="block w-52"><Lockup line="Platform reliability engineering" /></span>
            </State>
          </div>
        </Specimen>
      ))}
    </>
  );
}
