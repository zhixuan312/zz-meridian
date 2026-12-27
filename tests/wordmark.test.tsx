import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Lockup } from '@/components/base/lockup';
import { Wordmark } from '@/components/base/wordmark';

const drawn = (name: string, props: { label?: string } = {}) => render(<Wordmark name={name} {...props} />).container;

describe('a name in the brand\'s alphabet', () => {
  it('is drawn, one letter a group, and named by its label', () => {
    const svg = drawn('Atlas', { label: 'Atlas' }).querySelector('svg')!;
    expect(svg.querySelectorAll('g[transform]')).toHaveLength(5);
    expect(svg).toHaveAccessibleName('Atlas');
  });

  it('is drawn past ten letters too: the length is the lockup\'s rule, not a glyph that is missing', () => {
    expect(drawn('Observatory').querySelectorAll('g[transform]')).toHaveLength(11);
  });
});

describe('a name the alphabet has no glyph for', () => {
  it.each(['Orbit2', 'Acme Cloud', 'Größe', '東京'])('%s: nothing is thrown, and the name is the plain text the lockup sets', (name) => {
    const container = drawn(name, { label: name });
    expect(container.querySelector('svg')).toBeNull();
    const text = container.firstElementChild!;
    expect(text).toHaveTextContent(name);
    const lockup = render(<Lockup name={name} />).container.querySelector(`[data-lockup-words] > [title="${name}"]`)!;
    expect(text.className).toBe(lockup.className);
  });

  it('is said by its label where that is another word, and hidden without one, as the drawing is', () => {
    const labelled = drawn('Orbit2', { label: 'Orbit two' }).firstElementChild!;
    expect(labelled).toHaveAttribute('role', 'img');
    expect(labelled).toHaveAccessibleName('Orbit two');
    expect(drawn('Orbit2').firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('an empty name throws nothing and draws nothing', () => {
    const container = drawn('');
    expect(container.querySelector('svg')).toBeNull();
    expect(container).toHaveTextContent('');
  });
});
