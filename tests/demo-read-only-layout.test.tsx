import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const captured = vi.hoisted(() => ({ assistant: undefined as Promise<boolean> | undefined }));
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`redirect ${url}`); }, usePathname: () => '/', useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {}, refresh() {} }) }));
vi.mock('@/components/patterns/assistant/scope', () => ({ AssistantScope: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/views/workspace-chrome', () => ({ WorkspaceRail: () => null, WorkspaceBar: () => null, WorkspacePalette: () => null }));
vi.mock('@/views/console-live', () => ({ ConsoleLive: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/views/shell-alerts', () => ({ ShellAlerts: () => null }));
vi.mock('@/logic/alerts', () => ({ readAlerts: async () => null }));
vi.mock('@/data/access', () => ({ resolveAccess: async () => ({ tenantId: 'demo', subjectId: 'members_1', authorizationKey: 'demo:members_1:Owner:' }), chromeAccess: async () => null }));
vi.mock('@/components/base/shell', () => ({
  AppShell: ({ assistant, children }: { assistant: Promise<boolean>; children: ReactNode }) => { captured.assistant = assistant; return children; },
}));

import DashboardLayout from '../app/(dashboard)/layout';
import { served } from './served';

afterEach(() => { vi.unstubAllEnvs(); captured.assistant = undefined; });

describe('the assistant is not drawn in the read-only public demo', () => {
  it('resolves the shell assistant flag false even when ASSISTANT_* is set', async () => {
    vi.stubEnv('DEMO_READ_ONLY', '1');
    vi.stubEnv('ASSISTANT_PROVIDER', 'anthropic');
    vi.stubEnv('ASSISTANT_API_KEY', 'k');
    vi.stubEnv('ASSISTANT_MODEL', 'm');
    await served(DashboardLayout({ children: <p>page</p> }));
    expect(captured.assistant).toBeInstanceOf(Promise);
    expect(await captured.assistant).toBe(false);
  });

  it('resolves it true when read-only is off and ASSISTANT_* is set, so the existing switch is unchanged', async () => {
    vi.stubEnv('ASSISTANT_PROVIDER', 'anthropic');
    vi.stubEnv('ASSISTANT_API_KEY', 'k');
    vi.stubEnv('ASSISTANT_MODEL', 'm');
    await served(DashboardLayout({ children: <p>page</p> }));
    expect(captured.assistant).toBeInstanceOf(Promise);
    expect(await captured.assistant).toBe(true);
  });
});
