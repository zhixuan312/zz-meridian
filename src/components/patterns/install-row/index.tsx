'use client';

import { useRef, useSyncExternalStore, useState as useReactState } from 'react';
import { Download } from 'lucide-react';
import { app } from '@/app.config';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type Snapshot = { ready: boolean; installed: boolean; platform: 'ios' | 'mac' | null; canPrompt: boolean };

const SERVER_SNAPSHOT: Snapshot = { ready: false, installed: true, platform: null, canPrompt: false };
let deferred: InstallPrompt | null = null;
let installedFlag = false;
let platformFlag: 'ios' | 'mac' | null = null;
let snapshot: Snapshot = { ready: false, installed: true, platform: null, canPrompt: false };
const listeners = new Set<() => void>();

function notify() {
  snapshot = { ready: true, installed: installedFlag, platform: platformFlag, canPrompt: deferred !== null };
  for (const listener of listeners) listener();
}

function isInstalled(): boolean {
  if (typeof window === 'undefined') return true;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  return window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** iPhone and Mac Safari never fire `beforeinstallprompt`: the row teaches their two menu steps instead. */
function safariPlatform(): 'ios' | 'mac' | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|EdgiOS|OPR|OPiOS|Firefox|FxiOS/i.test(ua);
  return /Macintosh/i.test(ua) && safari ? 'mac' : null;
}

// Capture at module load: the row can live inside a menu that mounts only when opened, after the browser has already
// offered its install prompt.
if (typeof window !== 'undefined') {
  installedFlag = isInstalled();
  platformFlag = safariPlatform();
  snapshot = { ready: true, installed: installedFlag, platform: platformFlag, canPrompt: false };
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallPrompt;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installedFlag = true;
    notify();
  });
  try {
    window.matchMedia('(display-mode: standalone)').addEventListener('change', (event) => {
      if (event.matches) {
        installedFlag = true;
        notify();
      }
    });
  } catch {
    /* an older browser without a change listener still hides on the next load */
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshot = () => snapshot;
const getServerSnapshot = () => SERVER_SNAPSHOT;

function InstallSheet({ kind, name, title }: { kind: 'ios' | 'mac'; name: string; title?: boolean }) {
  const steps = kind === 'ios'
    ? ['1. Tap Share in Safari.', '2. Choose Add to Home Screen.']
    : ["1. In Safari's menu bar, choose File.", '2. Choose Add to Dock.'];
  return (
    <div className="flex flex-col items-start gap-2">
      {title ? <p className="t-section">{`Install ${name}`}</p> : null}
      {steps.map((step) => <p key={step} className="t-small text-ink-2">{step}</p>)}
      {title ? <Button variant="primary" className="mt-2">Done</Button> : null}
    </div>
  );
}

export type InstallRowProps = {
  className?: string;
  /** Defaults to `Install <App name>`. */
  label?: string;
  /** Preview only: draw a static specimen of one state instead of the live row. */
  preview?: 'row' | 'ios' | 'mac' | 'installed';
};

/**
 * The Install row: a menu row named `Install <App name>` that asks Chrome/Edge's own install prompt or teaches iPhone
 * and Mac Safari's two steps in a small sheet. It disappears once the app is installed and never prompts on its own.
 */
export function InstallRow({ className, label, preview }: InstallRowProps) {
  const live = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [open, setOpen] = useReactState<'ios' | 'mac' | null>(null);
  const row = useRef<HTMLButtonElement>(null);
  const name = app.name;
  const text = label ?? `Install ${name}`;

  if (preview === 'installed') return null;
  if (preview === 'ios' || preview === 'mac') return <InstallSheet kind={preview} name={name} title />;
  const visible = preview === 'row' || (live.ready && !live.installed && (live.platform !== null || live.canPrompt));
  if (!visible) return null;

  const press = async () => {
    if (live.platform) {
      setOpen(live.platform);
      return;
    }
    const prompt = deferred;
    if (!prompt) return;
    deferred = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') {
        installedFlag = true;
        notify();
      } else {
        notify();
      }
    } catch {
      notify();
    }
  };

  return (
    <>
      <button
        ref={row}
        type="button"
        onClick={() => void press()}
        className={cn(
          'press -mx-3 flex h-11 w-[calc(100%+1.5rem)] items-center gap-3 rounded-md px-3 text-left text-sm text-ink-2 transition-[color,background-color,transform] duration-(--dur-hover) hover:bg-fill-hover hover:text-ink [&_svg]:size-4 [&_svg]:text-ink-3',
          className,
        )}
      >
        <Download strokeWidth={1.75} />
        {text}
      </button>
      {open ? (
        <Dialog open onOpenChange={(next) => { if (!next) setOpen(null); }}>
          <DialogContent
            title={text}
            size="sm"
            // The dialog has no trigger of its own to go back to, so closing it hands focus to the row that opened it.
            onCloseAutoFocus={(e) => { e.preventDefault(); row.current?.focus(); }}
            footer={
              <DialogClose asChild>
                <Button variant="primary">Done</Button>
              </DialogClose>
            }
          >
            <InstallSheet kind={open} name={name} />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
