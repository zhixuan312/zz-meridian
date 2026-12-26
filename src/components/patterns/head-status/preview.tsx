'use client';

import { Specimen, State } from '@/system/specimen';
import { HeadStatus } from '.';

export default function HeadStatusPreview() {
  return (
    <>
      <Specimen label="The line" note="The whole line is one link to the page where the state is handled." className="items-start">
        <State label="Rest" className="w-full">
          <span className="text-ink-2"><HeadStatus href="/services">The Webhooks service is degraded</HeadStatus></span>
        </State>
        <State label="Hover: the line takes ink" className="w-full" still>
          <span className="text-ink-2 [&_a]:text-ink"><HeadStatus href="/services">The Webhooks service is degraded</HeadStatus></span>
        </State>
        <State label="Keyboard focus" className="w-full" still>
          <span className="text-ink-2 [&_a]:outline-2 [&_a]:outline-offset-2 [&_a]:outline-accent"><HeadStatus href="/services">The Webhooks service is degraded</HeadStatus></span>
        </State>
      </Specimen>
      <Specimen label="A long sentence" note="On a desk with a pointer it is one line, cut at its end. Under a finger, or under 1024px, it wraps." className="items-start">
        <State label="In a narrow head" className="w-full max-w-72">
          <HeadStatus href="/services">The Webhooks service is degraded and the Embeddings service is down in two regions</HeadStatus>
        </State>
      </Specimen>
    </>
  );
}
