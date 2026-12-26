import { Suspense } from 'react';
import { ShellTools } from '@/components/patterns/shell-tools';
import type { AlertsRead } from '@/logic/alerts';
import { DEMO_NOW } from '@/data/sample';

/** The tools with no alert: what the bell shows while the alerts are read, and for a person who may not be told any. */
function QuietTools({ rail }: { rail?: boolean }) {
  return <ShellTools alerts={[]} now={DEMO_NOW} rail={rail} />;
}

async function ToolsWithAlerts({ alerts, rail }: { alerts: Promise<AlertsRead | null>; rail?: boolean }) {
  const told = await alerts;
  return told ? <ShellTools alerts={told.alerts} now={new Date(told.now)} rail={rail} /> : <QuietTools rail={rail} />;
}

/**
 * The shell's tools with the product's alerts. The layout hands over the read's promise unawaited, settled on null when
 * the read is refused or fails, and it is resolved here behind a boundary of its own, so the frame never waits for it:
 * until it settles the tools are drawn with no alert, and null leaves them that way.
 */
export function ShellAlerts({ alerts, rail }: { alerts: Promise<AlertsRead | null>; /** The side bar's form: the alerts alone, beside the person. */ rail?: boolean }) {
  return (
    <Suspense fallback={<QuietTools rail={rail} />}>
      <ToolsWithAlerts alerts={alerts} rail={rail} />
    </Suspense>
  );
}
