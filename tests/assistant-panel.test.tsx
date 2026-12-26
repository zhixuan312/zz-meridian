import { act, fireEvent, waitFor, render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Tooltip } from 'radix-ui';

import { AppShell, PageFrame } from '@/components/base/shell';

// The shell resolves its assistant promise behind Suspense, so the render is awaited inside act.
const page = (assistant: boolean) =>
  act(async () => {
    render(
      <Tooltip.Provider>
        <AppShell rail={null} assistant={Promise.resolve(assistant)}>
          <PageFrame title="Home"><p>Traffic, reliability and spend.</p></PageFrame>
        </AppShell>
      </Tooltip.Provider>,
    );
  });

describe('the assistant in the shell', () => {
  test('with the assistant off, nothing of it renders', async () => {
    await page(false);
    // The launcher is a next/dynamic chunk, absent at first whatever the rule says: its module is loaded and the shell
    // given a turn to draw it, so a launcher drawn without the assistant would be there.
    await act(async () => { await import('@/components/patterns/assistant/launcher'); await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryAllByRole('button', { name: 'Ask' })).toHaveLength(0);
    expect(document.querySelector('[data-assistant]')).toBeNull();
  });

  test('with it on, the panel starts closed, the launcher opens it, and send waits for text', async () => {
    await page(true);
    expect(document.querySelector('[data-assistant]')).toBeNull();
    // The assistant's code loads on demand (next/dynamic), so the launcher arrives a moment after the shell.
    // On a loaded machine the import can take longer than waitFor's default second; the test is about the panel, not the clock.
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ask' }, { timeout: 10_000 }))[0]);
    await waitFor(() => expect(document.querySelector('[data-assistant]')).not.toBeNull(), { timeout: 10_000 });
    const panel = document.querySelector('[data-assistant]') as HTMLElement;
    const send = within(panel).getByRole('button', { name: /send/i });
    expect(send).toBeDisabled();
    fireEvent.change(within(panel).getByRole('textbox'), { target: { value: 'What is this page?' } });
    expect(send).toBeEnabled();
    fireEvent.click(within(panel).getByRole('button', { name: /close/i }));
    expect(document.querySelector('[data-assistant]')).toBeNull();
  });
});
