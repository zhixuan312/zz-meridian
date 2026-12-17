'use client';

import { State, Specimen } from '@/system/specimen';
import { InstallRow } from '.';

export default function InstallRowPreview() {
  return (
    <Specimen label="Install row" note="The row is shown in More and the workspace menu; it disappears once the app is installed. Never prompts on its own." stack>
      <State label="Row (Chrome, Edge, Android, or Safari on iPhone or Mac)">
        <div className="w-60 rounded-lg bg-surface-raised p-1 shadow-overlay"><InstallRow preview="row" /></div>
      </State>
      <State label="iPhone sheet (static, open)" still>
        <div className="w-80 rounded-lg bg-surface-raised p-5 shadow-overlay"><InstallRow preview="ios" /></div>
      </State>
      <State label="Mac Safari sheet (static, open)" still>
        <div className="w-80 rounded-lg bg-surface-raised p-5 shadow-overlay"><InstallRow preview="mac" /></div>
      </State>
      <State label="Installed (the row is absent)" still>
        <p className="t-small text-ink-3"><InstallRow preview="installed" />The row leaves the menu once the app is installed.</p>
      </State>
    </Specimen>
  );
}
