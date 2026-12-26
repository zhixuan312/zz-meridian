import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const toasts = vi.hoisted(() => [] as { tone: string; title: string }[]);
vi.mock('@/components/ui/toast', () => ({ UNDO_MS: 8000, toast: (t: { tone: string; title: string }) => { toasts.push(t); } }));

import { SettingsBody, type SaveWorkspace } from '@/views/settings';
const OFFLINE_WRITE = 'Nothing was saved. Try again when you are back online.';
const LOST_WRITE = 'The connection was lost. Check whether it was saved before you try again.';

const may = { workspaceRead: true, workspaceUpdate: true };
const record = { name: 'Acme Production', slug: 'acme' };
const name = () => screen.getByLabelText(/^Name/) as HTMLInputElement;
const saveButton = () => screen.queryByRole('button', { name: 'Save changes' });
const type = (value: string) => fireEvent.change(name(), { target: { value } });
const press = async () => { await act(async () => { fireEvent.click(saveButton()!); }); };

beforeEach(() => { toasts.length = 0; });

describe('saving the workspace in Settings', () => {
  it('offers nothing to save until something differs from what is saved', () => {
    render(<SettingsBody may={may} workspace={record} save={async () => ({ ok: true })} />);
    expect(saveButton()).toBeNull();
    type('Acme Staging');
    expect(saveButton()).not.toBeNull();
    type(record.name);
    expect(saveButton()).toBeNull();
  });

  it('sends the name it shows, says it was saved, and has nothing left to save', async () => {
    const sent: unknown[] = [];
    const save: SaveWorkspace = async (input) => { sent.push(input); return { ok: true }; };
    render(<SettingsBody may={may} workspace={record} save={save} />);
    type('  Acme Staging ');
    await press();
    expect(sent).toEqual([{ name: 'Acme Staging' }]);
    expect(toasts).toEqual([expect.objectContaining({ tone: 'positive', title: 'Workspace saved' })]);
    await waitFor(() => expect(saveButton()).toBeNull());
    expect(name().value.trim()).toBe('Acme Staging');
  });

  it('says why a refused save did not go through, keeps what was typed and stays unsaved', async () => {
    const save: SaveWorkspace = async () => ({ ok: false, error: 'You do not have permission to make this change.' });
    render(<SettingsBody may={may} workspace={record} save={save} />);
    type('Acme Staging');
    await press();
    expect(screen.getByText('You do not have permission to make this change.')).toBeTruthy();
    expect(toasts).toEqual([]);
    expect(name().value).toBe('Acme Staging');
    expect(saveButton()).not.toBeNull();
    // Discarding puts the saved name back, and the sentence leaves with the edit it was about.
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(name().value).toBe(record.name);
    expect(screen.queryByText('You do not have permission to make this change.')).toBeNull();
  });

  it('says so when a save never answers, keeps what was typed and can save again', async () => {
    // A dropped connection throws: the form was left saying it was saving, for good.
    render(<SettingsBody may={may} workspace={record} save={async () => { throw new Error('Failed to fetch'); }} />);
    type('Acme Staging');
    await press();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(name().value).toBe('Acme Staging');
    expect(saveButton()).not.toBeNull();
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false);
  });

  it.each([OFFLINE_WRITE, LOST_WRITE])('stays silent when the offline runtime refused the save itself (%s)', async (message) => {
    render(<SettingsBody may={may} workspace={record} save={async () => { throw new Error(message); }} />);
    type('Acme Staging');
    await press();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/could not be confirmed/i)).toBeNull();
    expect(toasts).toEqual([]);
    expect(name().value).toBe('Acme Staging');
    expect(saveButton()).not.toBeNull();
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false);
  });

  it('does not send a name that is empty', async () => {
    const sent: unknown[] = [];
    render(<SettingsBody may={may} workspace={record} save={async (input) => { sent.push(input); return { ok: true }; }} />);
    type('   ');
    await press();
    expect(sent).toEqual([]);
    expect(toasts).toEqual([]);
  });

  it('marks an emptied name invalid and describes it by the refusal, until a name is typed again', () => {
    render(<SettingsBody may={may} workspace={record} save={async () => ({ ok: true })} />);
    type('');
    expect(name().getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name().getAttribute('aria-describedby')!)!.textContent).toBe('Give the workspace a name: an invitation names it.');
    type('Acme Staging');
    expect(name().hasAttribute('aria-invalid')).toBe(false);
    expect(name().hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('what the workspace record holds', () => {
  it('takes a newer record when nothing is being edited, and keeps an edit in progress over it', () => {
    const save = async () => ({ ok: true }) as const;
    const { rerender } = render(<SettingsBody may={may} workspace={record} save={save} />);
    // Another tab saved, and the page was refreshed.
    rerender(<SettingsBody may={may} workspace={{ ...record, name: 'Acme Live' }} save={save} />);
    expect(name().value).toBe('Acme Live');
    type('Acme Edited');
    rerender(<SettingsBody may={may} workspace={{ ...record, name: 'Acme Newer' }} save={save} />);
    expect(name().value).toBe('Acme Edited');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(name().value).toBe('Acme Newer');
  });

  it('offers no change it could not save', () => {
    render(<SettingsBody may={may} workspace={record} />);
    expect(name().matches(':disabled')).toBe(true);
  });
});
