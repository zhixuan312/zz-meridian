import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Tooltip } from 'radix-ui';

import { AppShell, PageFrame } from '@/components/base/shell';

const page = (assistant: Promise<boolean>, tools: ReactNode = null) =>
  render(
    <Tooltip.Provider>
      <AppShell rail={null} tools={tools} assistant={assistant}>
        <PageFrame title="Home"><p>Traffic, reliability and spend.</p></PageFrame>
      </AppShell>
    </Tooltip.Provider>,
  );
const tools = (
  <>
    <button type="button">Search</button>
    <button type="button">Alerts</button>
  </>
);

describe('the shell with an assistant promise', () => {
  test('renders the page and reserves the launcher’s place, without a control, while pending', () => {
    page(new Promise<boolean>(() => {}));
    expect(screen.getByText('Traffic, reliability and spend.')).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'Ask' })).toHaveLength(0);
    const slot = document.querySelector('[data-assistant-slot]');
    expect(slot).not.toBeNull();
    expect(slot?.getAttribute('aria-hidden')).toBe('true');
    expect(slot?.querySelector('button, a, [tabindex]')).toBeNull();
  });
  test('shows the launcher once the promise says the assistant is configured', async () => {
    await act(async () => { page(Promise.resolve(true)); });
    expect((await screen.findAllByRole('button', { name: 'Ask' }))[0]).toBeTruthy();
  });
  test('keeps the assistant’s place first in the row and lets the tools end on the right edge', async () => {
    const p = Promise.resolve(false);
    page(p, tools);
    await act(async () => { await p; });
    const slot = document.querySelector('[data-assistant-slot]')!;
    const search = screen.getByRole('button', { name: 'Search' });
    const alerts = screen.getByRole('button', { name: 'Alerts' });
    // The place stands before the tools, and the last thing in the row is the bell.
    expect(slot.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(search.compareDocumentPosition(alerts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot.parentElement?.lastElementChild).toBe(alerts);
  });
  test('draws the launcher before Search once configured, so the keyboard order follows the row', async () => {
    await act(async () => { page(Promise.resolve(true), tools); });
    const launcher = (await screen.findAllByRole('button', { name: 'Ask' }))[0];
    const search = screen.getByRole('button', { name: 'Search' });
    expect(launcher.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  test('keeps the reserved place, inert, when it is not configured, so the row never shifts', async () => {
    const p = Promise.resolve(false);
    page(p);
    await act(async () => { await p; });
    expect(screen.queryAllByRole('button', { name: 'Ask' })).toHaveLength(0);
    const slot = document.querySelector('[data-assistant-slot]');
    expect(slot?.getAttribute('aria-hidden')).toBe('true');
    expect(slot?.querySelector('button, a, [tabindex]')).toBeNull();
    expect(document.querySelector('[data-assistant]')).toBeNull();
  });
});
