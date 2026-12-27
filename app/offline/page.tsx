import { app } from '@/app.config';
import { AppMark } from '@/components/base/app-mark';
import { BrandWordmark, branded } from '@/components/base/wordmark';
import { KeptList } from './kept-list';
import { TryAgain } from './try-again';

export const metadata = { title: 'Offline' };

/** The page for an address this device never kept: says the app opens by itself and lists what is still here. */
export default function Offline() {
  return (
    <main className="grid min-h-dvh place-items-center px-(--gutter) py-10">
      <div className="flex w-full max-w-80 flex-col items-center gap-3 text-center">
        {branded(app.name) ? <BrandWordmark height={28} label={app.name} /> : <AppMark size={32} />}
        <h1 className="t-section mt-2">You are offline</h1>
        <p className="t-small text-ink-2">{app.name} opens by itself when the connection is back.</p>
        <TryAgain />
        <KeptList />
      </div>
    </main>
  );
}
