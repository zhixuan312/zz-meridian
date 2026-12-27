'use client';

import { Activity, BarChart3, CircleDollarSign, FileText, FlaskConical, Gauge, KeyRound, LayoutGrid, Radio, Rocket, Settings, Ticket, UserRound, Users } from 'lucide-react';
import { app } from '@/app.config';
import { DIALOG_BODY, DIALOG_HEAD } from '@/components/ui/dialog';
import type { NavGroup } from '@/lib/app-contract';
import { Specimen } from '@/system/specimen';
import { MorePanel, PhoneBar, type BarWorkspace } from '.';

const PERSONAS = ['Maya Chen', 'Jonas Weber', 'Priya Nair', 'Lucas Meyer', 'Grace Liu'];
const USER = { name: 'Maya Chen', role: 'Owner' };
const VIEW_AS = {
  current: 'persona-0',
  options: PERSONAS.map((label, i) => ({ id: `persona-${i}`, label, disabled: i === PERSONAS.length - 1 })),
  choose: () => Promise.resolve(),
};

const MAIN: NavGroup[] = [{
  items: [
    { href: '/', label: 'Home', icon: LayoutGrid, needs: 'public' },
    { href: '/members', label: 'Members', icon: UserRound, needs: 'public' },
    { href: '/settings', label: 'Settings', icon: Settings, needs: 'public' },
    { href: '/system', label: 'Design', icon: LayoutGrid, needs: 'public' },
    { href: '/system/start', label: 'Docs', icon: FileText, needs: 'public' },
  ],
}];
const BUSINESS: NavGroup[] = [
  {
    label: 'Accounts',
    items: [
      { href: '/business', label: 'Revenue', icon: CircleDollarSign, needs: 'public' },
      { href: '/customers', label: 'Customers', icon: Users, needs: 'public' },
    ],
  },
  {
    label: 'Traffic',
    items: [
      { href: '/usage', label: 'Usage', icon: BarChart3, needs: 'public' },
      { href: '/requests', label: 'Requests', icon: Activity, needs: 'public', under: '/usage' },
    ],
  },
];
const ENGINEERING: NavGroup[] = [
  {
    label: 'Now',
    items: [
      { href: '/engineering', label: 'Now', icon: Radio, needs: 'public' },
      { href: '/services', label: 'Services', icon: Gauge, needs: 'public' },
      { href: '/operations-tickets', label: 'Tickets', icon: Ticket, needs: 'public' },
      { href: '/tests', label: 'Tests', icon: FlaskConical, needs: 'public' },
      { href: '/releases', label: 'Releases', icon: Rocket, needs: 'public' },
      { href: '/keys', label: 'API keys', icon: KeyRound, needs: 'public' },
    ],
  },
];
const MANY: NavGroup[] = [{
  label: 'Pages',
  items: Array.from({ length: 23 }, (_, i) => ({ href: `/page-${i + 1}`, label: `Page ${i + 1}`, icon: FileText, needs: 'public' as const })),
}];

const one = (nav: NavGroup[], id: string, label: string, href: string, active = true): BarWorkspace[] => [{ id, label, href, active, nav }];

const ALL: BarWorkspace[] = [
  { id: 'main', label: 'Main', href: '/', active: false, nav: MAIN },
  { id: 'business', label: 'Business', href: '/business', active: true, nav: BUSINESS },
  { id: 'engineering', label: 'Engineering', href: '/engineering', active: false, nav: ENGINEERING },
];

/** A bar on its ground at the bottom of a phone-sized frame; the capsule floats over whatever would be behind it. */
function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="flex w-72 max-w-full flex-col gap-2">
      <div className="relative h-40 overflow-hidden rounded-lg border border-line bg-ground [background-image:radial-gradient(circle_at_30%_20%,var(--accent-tint),transparent_60%)]">
        {children}
      </div>
      <figcaption className="text-2xs text-ink-3">{label}</figcaption>
    </figure>
  );
}

const Dot = ({ label, nav, path }: { label: string; nav: NavGroup[]; path: string }) => (
  <Frame label={label}>
    <PhoneBar form="phone" nav={nav} all={one(nav, 'main', 'Main', '/')} path={path} user={USER} />
  </Frame>
);

export default function PhoneBarPreview() {
  const counted: NavGroup[] = ENGINEERING.map((g) => ({ ...g, items: g.items.map((i) => (i.href === '/releases' ? { ...i, badge: '3' } : i)) }));
  const chosen: NavGroup[] = [{
    items: [
      { href: '/', label: 'Home', icon: LayoutGrid, needs: 'public' },
      { href: '/releases', label: 'Releases', icon: Rocket, needs: 'public', bar: true },
      { href: '/operations-tickets', label: 'Tickets', icon: Ticket, needs: 'public', bar: true },
      { href: '/keys', label: 'API keys', icon: KeyRound, needs: 'public' },
    ],
  }];
  const long: NavGroup[] = [{
    items: [
      { href: '/', label: 'Home', icon: LayoutGrid, needs: 'public' },
      { href: '/business', label: 'Revenue and accounts', icon: CircleDollarSign, needs: 'public' },
      { href: '/engineering', label: 'Engineering overview', icon: Radio, needs: 'public' },
      { href: '/usage', label: 'Usage', icon: BarChart3, needs: 'public' },
    ],
  }];
  return (
    <>
      <Specimen label="The bar" note="One floating capsule 16px from the sides and the bottom, 64px high, fully round: four page places and More while the workspace has four pages the person may open. Places 1-3 never move; place 4 is the last top-level page opened from More, or the fourth starting place until then. Icon and name; the lens slides to the page in view and leaves at the press." stack>
        <div className="flex flex-wrap gap-6">
          <Dot label="Home is current: the first place holds the lens" nav={MAIN} path="/" />
          <Dot label="Requests is a sub page of Usage: the parent's place lights" nav={BUSINESS} path="/requests" />
          <Dot label="A page the bar does not hold lights More; a counted page hidden in More puts a dot on it" nav={counted} path="/keys" />
          <Dot label="Long names are cut with an ellipsis; the whole names are in More" nav={long} path="/" />
          <Dot label="An adopter marks bar: true on Releases and Tickets: they take the first two places, the unmarked Home and API keys fill the rest in navigation order, and More is last" nav={chosen} path="/releases" />
          <Dot label="Twenty-three pages in one workspace: still at most five places, the fourth holding the page last opened from More" nav={MANY} path="/page-7" />
        </div>
      </Specimen>
      <Specimen label="The bar in view 3 of the workspaces bar" note="One workspace at a time; a workspace with no page this person may open is left out." stack>
        <div className="flex flex-wrap gap-6">
          <Frame label="Business: Revenue, Customers, Usage in the three fixed places, the fourth place until a page is opened from More, and More">
            <PhoneBar form="phone" nav={BUSINESS} all={ALL} path="/business" user={USER} />
          </Frame>
          <Frame label="Engineering: a workspace with more than four pages; the fourth is the default fourth until More is used">
            <PhoneBar form="phone" nav={ENGINEERING} all={ALL} path="/engineering" user={USER} />
          </Frame>
        </div>
      </Specimen>
      <Specimen label="More, open" note="Drawn inline. With more than one workspace the names run across the top, the current one marked; below them the current workspace's pages in their navigation groups; then the install row, the account with View as beside it, appearance and sign out. Switching workspace keeps the sheet the same height." stack>
        <div className="flex flex-wrap gap-6">
          {/* A phone's width and the sheet's own insets, so the strip of workspaces ends on the sheet's edges and the account's name has its room. */}
          <div className="w-[390px] max-w-full overflow-hidden rounded-xl border border-line bg-surface-raised shadow-overlay">
            <div className={DIALOG_HEAD}><p className="t-section">{app.name}</p></div>
            <div className={DIALOG_BODY}><MorePanel all={ALL} path="/business" user={USER} viewAs={VIEW_AS} /></div>
          </div>
          <div className="w-[390px] max-w-full overflow-hidden rounded-xl border border-line bg-surface-raised shadow-overlay">
            <div className={DIALOG_HEAD}><p className="t-section">{app.name}</p></div>
            <div className={DIALOG_BODY}><MorePanel all={one(BUSINESS, 'business', 'Business', '/business')} path="/requests" user={USER} /></div>
          </div>
        </div>
      </Specimen>
    </>
  );
}
