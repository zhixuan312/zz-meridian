// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { liveStream } from '@/data/live-stream';
import { members } from '@/data/collections';

function tap(res: Response) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  const state = { text: '' };
  void (async () => {
    for (;;) {
      const chunk = await reader.read().catch(() => ({ done: true as const, value: undefined }));
      if (chunk.done) return;
      state.text += dec.decode(chunk.value);
    }
  })();
  return { state, cancel: () => reader.cancel().catch(() => {}) };
}

describe('the build frame', () => {
  it('names the build the server serves before the greeting, so a tab from another build stops first', async () => {
    const ac = new AbortController();
    const t = tap(liveStream({ names: ['members'], collections: [members], signal: ac.signal, authorize: async () => true, build: 'build-new' }));
    await vi.waitFor(() => expect(t.state.text).toContain('event: resync'));
    expect(t.state.text.startsWith('event: build\ndata: {"id":"build-new"}\n\n')).toBe(true);
    expect(t.state.text.indexOf('event: build')).toBeLessThan(t.state.text.indexOf('event: resync'));
    expect(t.state.text).toContain('event: resync\ndata: {"collections":["members"]}');
    ac.abort(); await t.cancel();
  });

  it('sends it before a synced greeting too, and sends none when the server has no build id', async () => {
    const ac = new AbortController();
    const t = tap(liveStream({ names: ['members'], collections: [members], signal: ac.signal, authorize: async () => true, build: 'build-new', since: { members: members.revision!() } }));
    await vi.waitFor(() => expect(t.state.text).toContain('event: synced'));
    expect(t.state.text.startsWith('event: build\ndata: {"id":"build-new"}\n\nevent: synced\n')).toBe(true);
    ac.abort(); await t.cancel();
    const plain = new AbortController();
    const noBuild = tap(liveStream({ names: ['members'], collections: [members], signal: plain.signal, authorize: async () => true }));
    await vi.waitFor(() => expect(noBuild.state.text).toContain('event: resync'));
    expect(noBuild.state.text).not.toContain('event: build');
    plain.abort(); await noBuild.cancel();
  });

});
