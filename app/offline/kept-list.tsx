'use client';

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import * as appConfig from '@/app.config';
import { formatShowing, keptPaths } from '@/lib/kept';

type Row = { href: string; label: string; at: number };
/** A project without workspaces deletes the export: read it as optional, as the shell does. */
type NamedWorkspaces = Record<string, { label: string; homeHref: string }>;

/** Pages kept on this device, the tabs in the app's own order first, each with the time it was read. */
function rowsFrom(kept: Map<string, number>): Row[] {
  const labels = new Map<string, string>();
  for (const group of appConfig.nav) for (const item of group.items) labels.set(item.href, item.label);
  const spaces = (appConfig as { workspaces?: NamedWorkspaces }).workspaces;
  for (const workspace of Object.values(spaces ?? {})) if (!labels.has(workspace.homeHref)) labels.set(workspace.homeHref, workspace.label);
  const labelFor = (href: string) => {
    const url = new URL(href, 'http://local');
    const exact = labels.get(url.pathname);
    if (exact) return url.search ? `${exact} (${url.search.slice(1)})` : exact;
    for (const [base, label] of labels) {
      if (base !== '/' && (url.pathname === base || url.pathname.startsWith(`${base}/`))) {
        const rest = url.pathname.slice(base.length).replace(/^\//, '').split('/').filter(Boolean).join(' / ');
        return rest ? `${label} · ${rest}` : label;
      }
    }
    return url.pathname === '/' ? appConfig.app.name : url.pathname.replace(/^\//, '').split('/').join(' · ');
  };
  const order = [...labels.keys()];
  const known = order.flatMap((href) => {
    const found = [...kept.entries()].filter(([key]) => key === href || key.startsWith(`${href}?`));
    return found.map(([key, at]) => ({ href: key, label: labelFor(key), at }));
  });
  const rest = [...kept.entries()]
    .filter(([key]) => !known.some((row) => row.href === key))
    .sort((a, b) => b[1] - a[1])
    .map(([key, at]) => ({ href: key, label: labelFor(key), at }));
  return [...known, ...rest];
}

export function KeptList() {
  const [rows, setRows] = useState<Row[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => {
      const at = Date.now();
      void keptPaths().then((kept) => {
        if (!live) return;
        setNow(at);
        setRows(rowsFrom(kept));
      });
    };
    load();
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  if (!rows.length) return null;
  return (
    <section className="mt-6 w-full text-left">
      <h2 className="t-small pb-1.5 text-ink-3">Read before, still here</h2>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {rows.map((row) => (
          <li key={row.href}>
            <a href={row.href} className="flex h-12 items-center gap-2 px-4 text-sm">
              <span className="flex-1 truncate">{row.label}</span>
              <span className="t-num text-xs text-ink-3">{formatShowing(new Date(row.at), now).replace(/^showing /, '')}</span>
              <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
