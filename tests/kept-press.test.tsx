import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKeptPress } from '@/components/base/shell/moves';

/**
 * While React starts a move it answers no event, so a press in that frame was lost: a button did nothing and a link was
 * followed as a full page load. React's silence is stood in for by stopping the event before the document hears it.
 */
const doc = document as Document & { activeViewTransition?: unknown };
let deaf: AbortController;
const silence = () => {
  deaf = new AbortController();
  // React listens on the test's container, under the document: the event is kept from it and still reaches the window.
  const on = document.body.firstElementChild!;
  on.addEventListener('click', (e) => { e.stopImmediatePropagation(); window.dispatchEvent(relay(e)); }, { capture: true, signal: deaf.signal });
};
/** The same press as the window would hear it, with its target and its refusal passed through. */
const relay = (e: Event) => {
  const heard = new PointerEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(heard, 'target', { value: e.target });
  heard.preventDefault = () => e.preventDefault();
  return heard;
};

function Frame({ onPress }: { onPress: () => void }) {
  const heard = useKeptPress();
  return (
    <div data-drawer-frame onPointerDownCapture={heard} onClickCapture={heard}>
      <button type="button" onClick={onPress}>Usage pages</button>
    </div>
  );
}

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

afterEach(() => { deaf?.abort(); delete doc.activeViewTransition; });

describe('a press while a move starts', () => {
  it('is given again until React answers it, and then once only', async () => {
    const onPress = vi.fn();
    render(<Frame onPress={onPress} />);
    doc.activeViewTransition = {};
    silence();
    expect(fireEvent.click(screen.getByRole('button'))).toBe(false);
    expect(onPress).not.toHaveBeenCalled();
    deaf.abort();
    await frame(); await frame(); await frame();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is forgotten when its control is gone', async () => {
    const onPress = vi.fn();
    const { unmount } = render(<Frame onPress={onPress} />);
    doc.activeViewTransition = {};
    const button = screen.getByRole('button');
    const again = vi.spyOn(button, 'dispatchEvent');
    silence();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    unmount();
    await frame(); await frame();
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('is left alone when no move runs, and when React answered it', async () => {
    const onPress = vi.fn();
    render(<Frame onPress={onPress} />);
    fireEvent.click(screen.getByRole('button'));
    doc.activeViewTransition = {};
    expect(fireEvent.click(screen.getByRole('button'))).toBe(true);
    await frame(); await frame();
    expect(onPress).toHaveBeenCalledTimes(2);
    delete doc.activeViewTransition;
    silence();
    expect(fireEvent.click(screen.getByRole('button'))).toBe(true);
    await frame(); await frame();
    expect(onPress).toHaveBeenCalledTimes(2);
  });
});
