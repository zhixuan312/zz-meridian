'use client';

import { Specimen, State } from '@/system/specimen';
import { Wordmark, drawable } from '.';

const NAMES = ['Meridian', 'Atlas', 'Playground'];
const UNDRAWABLE = [
  { name: 'Acme Cloud', why: 'two words' },
  { name: 'Orbit2', why: 'a digit' },
  { name: 'Observatory', why: 'eleven letters' },
];

export default function WordmarkPreview() {
  return (
    <>
      <Specimen label="Names" note="One word of at most ten letters, drawn in capitals.">
        {NAMES.map((name) => <State key={name} label={`${name.length} letters`}><Wordmark name={name} label={name} /></State>)}
      </Specimen>
      <Specimen label="Sizes" note="size is the height of the letters in px.">
        <State label="16px, the default"><Wordmark name="Meridian" label="Meridian" /></State>
        <State label="17px, the head of a standalone page"><Wordmark name="Meridian" size={17} label="Meridian" /></State>
        <State label="32px"><Wordmark name="Meridian" size={32} label="Meridian" /></State>
      </Specimen>
      <Specimen label="Frame" note="The hairline shows the drawing's box; it is not part of the wordmark.">
        <State label="Default: half a stroke of room"><span className="inline-flex border border-line"><Wordmark name="Meridian" size={32} label="Meridian" /></span></State>
        <State label="Tight: the letters' own box"><span className="inline-flex border border-line"><Wordmark name="Meridian" size={32} tight label="Meridian" /></span></State>
      </Specimen>
      <Specimen label="Ink" note="The letters take the text colour around them.">
        <State label="Ink, the first"><span className="inline-flex text-ink"><Wordmark name="Meridian" size={24} label="Meridian" /></span></State>
        <State label="Ink, the third"><span className="inline-flex text-ink-3"><Wordmark name="Meridian" size={24} label="Meridian" /></span></State>
        <State label="Accent ink"><span className="inline-flex text-accent-ink"><Wordmark name="Meridian" size={24} label="Meridian" /></span></State>
      </Specimen>
      <Specimen label="Named or hidden">
        <State label="With a label: an image with that name"><Wordmark name="Meridian" label="Meridian" /></State>
        <State label="Without one: hidden, the name said as text beside it">
          <span className="inline-flex"><Wordmark name="Meridian" /><span className="sr-only">Meridian</span></span>
        </State>
      </Specimen>
      <Specimen label="A name it cannot draw" note="drawable() is false for two words, a digit or an eleventh letter; the caller sets such a name in the brand's face.">
        {UNDRAWABLE.map(({ name, why }) => (
          <State key={name} label={`Set as text: ${why}`}>
            {drawable(name) ? <Wordmark name={name} label={name} /> : <span className="text-md font-semibold">{name}</span>}
          </State>
        ))}
      </Specimen>
    </>
  );
}
