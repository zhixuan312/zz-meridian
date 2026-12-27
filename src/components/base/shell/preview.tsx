'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Specimen, State } from '@/system/specimen';
import { PageTitle, Row } from '@/components/base/shell';
import { LeaveQuestion } from '@/components/base/shell/leave-question';
import { app } from '@/app.config';

const Cell = ({ label, tall }: { label: string; tall?: boolean }) => (
  <Card className={`grid place-items-center ${tall ? 'h-36' : 'h-24'}`}>
    <span className="t-eyebrow">{label}</span>
  </Card>
);

/** A masthead's text column, drawn with the shell's own heading: the kicker, which a page draws under a finger from 1024px and never under a pointer, the heading and, for a page headed by its name, the one line under it. */
function Masthead({ name, title, lead }: { name?: string; title?: string | null; lead?: string }) {
  return (
    <div className="w-full">
      <p className="t-kicker mb-4 max-lg:hidden desk:hidden">{app.name} · {app.workspace}</p>
      <PageTitle name={name} title={title} />
      {lead ? <p className="text-base leading-6 text-ink-2 touch:mt-3 desk:mt-0.5">{lead}</p> : null}
    </div>
  );
}

/** The frame's regions as boxes, at rest: the tools are the dashed place of the assistant, the field of Search and the disc of the alerts. */
function Frame({ pointer }: { pointer?: boolean }) {
  const ask = <span className="h-6 w-12 shrink-0 rounded-md border border-dashed border-line-strong" />;
  const search = <span className={`h-6 rounded-md border border-line-strong ${pointer ? 'w-full' : 'w-24'}`} />;
  const bell = <span className="size-6 shrink-0 rounded-full border border-line-strong" />;
  return (
    <div className="grid h-80 w-full grid-cols-[7rem_1fr] overflow-hidden rounded-xl border border-line">
      <div className="flex flex-col gap-3 border-r border-line bg-frame p-3">
        <p className="t-eyebrow">Rail</p>
        {pointer ? <>{search}<span className="mt-auto flex justify-end">{bell}</span></> : null}
      </div>
      <div className="flex min-w-0 flex-col">
        {pointer ? null : <div className="flex h-11 items-center justify-end gap-2 px-4">{ask}{search}{bell}</div>}
        <div className={`flex-1 overflow-hidden px-4 pb-4 ${pointer ? 'pt-4' : 'pt-1'}`}>
          {pointer ? null : <p className="t-kicker mb-2">{app.name} · {app.workspace}</p>}
          <div className="flex items-center justify-between gap-4">
            <p className="text-xl font-semibold tracking-[-0.03em]">Home</p>
            {pointer ? ask : null}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="col-span-2 h-24 rounded-lg border border-accent-line bg-accent-tint" />
            <div className="h-24 rounded-lg border border-line bg-surface" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The shell's own question, asked by a button: Stay and Leave both close it here, since there is nowhere to go. */
function AskToLeave() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button onClick={() => setAsking(true)}>Leave this page</Button>
      {asking ? <LeaveQuestion onStay={() => setAsking(false)} onLeave={() => setAsking(false)} /> : null}
    </>
  );
}

export default function ShellPreview() {
  return (
    <>
      <Specimen label="The frame, as a diagram" stack note="Diagrams of the frame's regions, not the shell itself: every console page of the product is the shell drawn for real. One scroller per page. The rail keeps its own scroll; the masthead scrolls away. Under a pointer the top bar holds no tools and is not seen until the page scrolls: Search and the alerts are in the rail, and Ask stands at the page's top right. Under a finger the tools are in the top bar: the assistant's place first, left of Search, so the bell always ends the row on the cards' right edge.">
        <State label="Under a pointer" className="w-full"><Frame pointer /></State>
        <State label="Under a finger, from 1024px" className="w-full"><Frame /></State>
      </Specimen>
      <Specimen label="A page headed by a sentence" note="A page that leads with figures says what they come to. Under a pointer the page's name heads it and the sentence is the one line under the name; under a finger the sentence is drawn alone and the name is read out, and shown by the top bar. The sentence is running text, 14px on a 24px line, and while it is on its way bars hold its room, so nothing under it moves when it arrives.">
        <State label="The sentence · the heading reads &quot;Home: The highest 30 days yet…&quot;" className="w-full">
          <Masthead name="Home" title="The highest 30 days yet: $3,300,438.74, the 3rd record in a row" />
        </State>
        <State label="A longer sentence · one line on a desk, two on a phone" className="w-full">
          <Masthead name="Revenue" title="All 24 Enterprise customers sent more this week than last, in the highest 30 days yet" />
        </State>
        <State label="On its way · the name is already in the heading, and bars hold the sentence's room: one under a pointer, up to two under a finger" className="w-full">
          <Masthead name="Usage" />
        </State>
        <State label="Came to nothing · the page could not work its sentence out, so its name heads it" className="w-full">
          <Masthead name="Home" title={null} />
        </State>
        <State label="A page headed by its name · a list, a form, Settings" className="w-full">
          <Masthead title="Members" lead="Everyone in the workspace, with their role and when they were last seen." />
        </State>
      </Specimen>
      <Specimen label="The splits" note="A page is a stack of rows; a row is one card, or cards split 1/2, thirds, 2/3 or 1/3. Cards in a row are the same height. Drawn here at their 1024px-and-up geometry; below 1024px every split stacks to one column. Under a pointer they follow the page's own width too: below 900px of it thirds is two and one across, and 2/3 and 1/3 are two halves.">
        <div className="flex w-full flex-col gap-3">
          <div className="grid gap-3"><Cell label="Full · <Row>" /></div>
          <div className="grid grid-cols-2 gap-3"><Cell label="1/2" /><Cell label="1/2" /></div>
          <div className="grid grid-cols-3 gap-3"><Cell label="thirds" /><Cell label="thirds" /><Cell label="thirds" /></div>
          <div className="grid grid-cols-3 gap-3"><div className="col-span-2"><Cell label="2/3" tall /></div><Cell label="1/3" tall /></div>
          <div className="grid grid-cols-3 gap-3"><Cell label="1/3" /><div className="col-span-2"><Cell label="2/3" /></div></div>
        </div>
      </Specimen>
      <Specimen label="Tiles" note="A row of tiles is one card divided by hairlines. In a window under 768px each tile is a row of it. From there it counts columns from its own width and never leaves a hole: four are four or two across, three are three, or two with the last spanning the row. Five or more run in rows of two, then three, and the last tile spans what its row leaves.">
        <div className="flex w-full flex-col gap-3">
          <Row split="tiles"><Cell label="Tile" /><Cell label="Tile" /><Cell label="Tile" /><Cell label="Tile" /></Row>
          <Row split="tiles">{[1, 2, 3, 4, 5].map((i) => <Cell key={i} label={`Tile ${i} of 5`} />)}</Row>
          <Row split="tiles">{[1, 2, 3, 4, 5, 6, 7].map((i) => <Cell key={i} label={`Tile ${i} of 7`} />)}</Row>
        </div>
      </Specimen>
      <Specimen label="Three widths" note="A page names one. `data` is the canvas; `form` and `reading` are narrower measures that fill it until the canvas is wider than the page needs: past that a form page keeps the left edge every page has, and a document to read is centred. The bar is each width against the 1560px the layout is designed at.">
        <State label="data · fills the canvas at every width" className="w-full">
          <div className="h-8 w-full rounded-md border border-dashed border-line-strong bg-fill-hover" />
        </State>
        <State label="form · a form page's measure: its head column, a `field-width` card and the gutter, from the left edge" className="w-full">
          <div className="h-8 w-[80%] rounded-md border border-dashed border-line-strong bg-fill-hover" />
        </State>
        <State label="reading · 832px, centred: one long document, such as an article" className="w-full">
          <div className="mx-auto h-8 w-[53%] rounded-md border border-dashed border-line-strong bg-fill-hover" />
        </State>
      </Specimen>
      <Specimen label="Leaving with unsaved changes" note="While a form section on the page has unsaved changes, following a link, choosing a destination or a workspace, or a table row asks first. Stay closes the question and changes nothing; Leave goes where the person was going. A link opened in a new tab is never asked about, and closing the tab gets the browser's own warning.">
        <State label="The question, asked by the shell's own component: press the button">
          <AskToLeave />
        </State>
      </Specimen>
    </>
  );
}
