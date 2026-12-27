'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Tooltip } from 'radix-ui';
import { MoreHorizontal, Plus } from 'lucide-react';
import { PageFrame } from '@/components/base/shell';
import { keepHyphenated } from '@/components/base/text-roles';
import { useShareView } from '@/components/base/use-share-view';
import { Records } from '@/components/templates/records';
import { Badge, type Tone } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { AskAbout } from '@/components/patterns/ask-about';
import { MetricTile } from '@/components/patterns/metric-tile';
import { DataTable, useQueryState, useSearchDraft, type Column } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { formatRelative } from '@/lib/format-date';
import { useLive, type Revisions } from '@/lib/live';
import { offlineWrite } from '@/lib/kept';
import type { Ticket } from '@/data/sample';
import type { TicketRow } from '@/data/tickets';
import { matchingTickets, TICKET_METRICS, ticketCounts, ticketsContext } from '@/logic/tickets-context';
import type { ActionResult } from '@/lib/collection';
import { capitalise } from '@/lib/format';
import { TICKET_STEPS as STEPS } from '@/lib/ticket-steps';

type Draft = { title: string; service: string; priority: Ticket['priority']; assigneeId: string | null; summary: string };
type Change = Partial<Pick<Ticket, 'state'>>;

/** The steps a ticket may take from each state, in the order a row offers them: the boundary enforces the same five. */
/** Colour only where a row needs a look: a high priority and a waiting ticket. Normal work stays quiet. */
// A high priority is the one that matters, so it wears the pigment; red is kept for what failed.
const PRIORITY_TONE: Record<Ticket['priority'], Tone> = { high: 'accent', normal: 'neutral', low: 'neutral' };
const STATE_TONE: Record<Ticket['state'], Tone> = { open: 'neutral', waiting: 'warning', closed: 'neutral' };
const PRIORITY_RANK: Record<Ticket['priority'], number> = { low: 0, normal: 1, high: 2 };
const NOBODY = 'nobody';

const choices = (words: readonly string[]) => words.map((w) => ({ value: w, label: capitalise(w) }));
const blank = (services: string[]): Draft => ({ title: '', service: services[0] ?? '', priority: 'normal', assigneeId: null, summary: '' });

/**
 * `now` is the read's observation time, so an age is never fresher than the data. `may` is what the page asked of the
 * action table, so a control the person may not use is not drawn at all and nothing says why (both true when it is left
 * out, for a view mounted on its own). `services` and `assignees` are what the form offers.
 * The two functions are the page's server actions: the view calls them, shows a refusal and refreshes the route.
 */
export function TicketsView({ rows, now, revisions, may = { create: true, update: true }, services, assignees, createTicket, updateTicket }: {
  rows: TicketRow[];
  now: string;
  revisions?: Revisions;
  may?: { create: boolean; update: boolean };
  services: string[];
  assignees: { id: string; name: string }[];
  createTicket: (draft: Draft) => Promise<ActionResult>;
  updateTicket: (id: string, change: Change) => Promise<ActionResult>;
}) {
  const router = useRouter();
  useLive(['tickets'], revisions);
  const asOf = new Date(now);
  const [f, set] = useQueryState({ q: '', state: 'all', priority: 'all', sort: 'changed', dir: 'desc', page: '1' });
  // The box shows each key; the address, and so the list, follows when the typing stops.
  const [search, setSearch] = useSearchDraft(f.q, (q) => set({ q, page: '1' }));
  const matching = useMemo(() => matchingTickets(rows, { q: f.q, state: f.state, priority: f.priority }), [rows, f.q, f.state, f.priority]);
  const isFiltered = f.q !== '' || f.state !== 'all' || f.priority !== 'all';
  const filters = [f.state !== 'all' && f.state, f.priority !== 'all' && `${f.priority} priority`, f.q && `matching "${f.q}"`].filter(Boolean).join(', ');
  useShareView(ticketsContext(rows, now, f));
  const clear = () => set({ q: '', state: 'all', priority: 'all', page: '1' });
  const counts = ticketCounts(rows);
  const high = (state: TicketRow['state']) => rows.filter((t) => t.state === state && t.priority === 'high').length;

  // Create and each row's move are separate transitions, so the form reads busy only while a ticket is being made.
  const [making, startMaking] = useTransition();
  const [, startMoving] = useTransition();
  const sending = useRef(false);
  const moving = useRef(new Set<string>());
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => blank(services));
  /** Why the server did not create the ticket: said inside the open form, which keeps what was typed. */
  const [refusal, setRefusal] = useState<string | null>(null);

  const open = () => {
    if (!may.create) return;
    if (!services.length) {
      toast({
        tone: 'neutral',
        title: 'No services available',
        description: 'A ticket needs a service. Ask your workspace administrator to add one, then refresh.',
        action: { label: 'Refresh', onClick: () => router.refresh() },
      });
      return;
    }
    setDraft((current) => services.includes(current.service) ? current : { ...current, service: services[0] });
    setRefusal(null);
    setCreating(true);
  };
  const create = () => {
    if (sending.current) return;
    sending.current = true;
    setRefusal(null);
    startMaking(async () => {
      try {
        const answer = await createTicket(draft);
        if (answer.ok) {
          setCreating(false);
          setDraft(blank(services));
          toast({ tone: 'positive', title: 'Ticket created', description: `${draft.title.trim()} is open.` });
          router.refresh();
        } else {
          setRefusal(answer.error);
        }
      } catch (e) {
        if (!offlineWrite(e)) setRefusal('The ticket could not be created. Try again.');
      } finally {
        sending.current = false;
      }
    });
  };

  /** One step on one ticket: refused with its reason in a toast, changing nothing, or refreshed into place. */
  const move = (t: TicketRow, state: Ticket['state']) => {
    if (moving.current.has(t.id)) return;
    moving.current.add(t.id);
    startMoving(async () => {
      try {
        const answer = await updateTicket(t.id, { state });
        if (answer.ok) {
          toast({ tone: 'neutral', title: `Moved to ${state}`, description: t.title });
          router.refresh();
        } else {
          toast({ tone: 'critical', title: 'Could not move the ticket', description: answer.error });
        }
      } catch (e) {
        if (!offlineWrite(e)) toast({ tone: 'critical', title: 'Could not move the ticket', description: 'Try again.' });
      } finally {
        moving.current.delete(t.id);
      }
    });
  };

  const columns: Column<TicketRow>[] = [
    {
      key: 'title', header: 'Ticket', grow: true, truncate: true, mobile: 'title', sortValue: (t) => t.title, title: (t) => `${t.title} · ${t.service}`,
      cell: (t) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{keepHyphenated(t.title)}</span>
          <span className="t-caption truncate">{t.service}</span>
        </span>
      ),
    },
    {
      key: 'priority', header: 'Priority', mobile: 'fact', sortValue: (t) => PRIORITY_RANK[t.priority], cell: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{capitalise(t.priority)}</Badge>,
      // One fact, not three: the state is told with the priority, so a row's line is not a list of words. The two
      // words the tone rule above calls for a look keep their colour here — a phone was the one surface that dropped
      // it, so a waiting ticket read like any other until the word was found. One element, since a cell's content is
      // one flex item and a fragment's parts would space and wrap apart.
      mobileCell: (t) => (
        <span>
          <span className={PRIORITY_TONE[t.priority] === 'accent' ? 'font-medium text-ink' : undefined}>{capitalise(t.priority)} priority</span>
          {may.update ? <> · <span className={STATE_TONE[t.state] === 'warning' ? 'text-warning-ink' : undefined}>{capitalise(t.state)}</span></> : null}
        </span>
      ),
    },
    // On a phone the state is told with the priority: a card keeps one status, and that is the row's step.
    { key: 'state', header: 'State', mobile: may.update ? 'hidden' : 'status', sortValue: (t) => t.state, cell: (t) => <Badge tone={STATE_TONE[t.state]} dot>{capitalise(t.state)}</Badge> },
    {
      // The page's head promises who has each ticket, so this column stays while the table is a table; the two times go first.
      key: 'assignee', header: 'Assigned to', muted: true, mobile: 'fact', sortValue: (t) => t.assignee ?? '',
      cell: (t) => (t.assignee ? t.assignee : <span className="text-ink-3">Nobody</span>),
      mobileCell: (t) => (t.assignee ? `Assigned to ${t.assignee}` : 'Assigned to nobody'),
    },
    { key: 'opened', header: 'Opened', numeric: true, muted: true, hideBelow: 'lg', mobile: 'hidden', sortValue: (t) => t.openedAt, cell: (t) => formatRelative(t.openedAt, asOf) },
    { key: 'changed', header: 'Last changed', numeric: true, hideBelow: 'lg', mobile: 'fact', sortValue: (t) => t.updatedAt, cell: (t) => formatRelative(t.updatedAt, asOf), mobileCell: (t) => `Changed ${formatRelative(t.updatedAt, asOf)}` },
    ...(may.update ? [{
      key: 'steps', header: <span className="sr-only">Actions</span>, align: 'right' as const, mobile: 'status' as const,
      cell: (t: TicketRow) => (
        <Menu>
          <MenuTrigger asChild>
            <IconButton size="sm" variant="ghost" label={`Change state of ${t.title}`} icon={<MoreHorizontal />} />
          </MenuTrigger>
          <MenuContent align="end">
            {STEPS[t.state].map((s) => <MenuItem key={s} onSelect={() => move(t, s)}>Move to {s}</MenuItem>)}
          </MenuContent>
        </Menu>
      ),
    }] : []),
  ];

  const M = TICKET_METRICS;
  const newTicket = may.create ? <Button variant="primary" icon={<Plus />} aria-haspopup={services.length ? 'dialog' : undefined} onClick={open}>New ticket</Button> : undefined;
  return (
    <PageFrame
      title="Tickets"
      description="The work the team tracks against a service: what is open, what is waiting, and who has it."
      primary={newTicket}
    >
      <Records
        empty={!rows.length}
        summary={
          <>
            {/* Every cell of the band says one thing under its figure: how many of them are high priority. */}
            <MetricTile label={M.open.label} value={counts.open} format={(n) => String(n)} hint={M.open.hint} note={`${high('open')} high priority`} emphasis />
            <MetricTile label={M.waiting.label} value={counts.waiting} format={(n) => String(n)} hint={M.waiting.hint} note={`${high('waiting')} high priority`} />
            <MetricTile label={M.closed.label} value={counts.closed} format={(n) => String(n)} hint={M.closed.hint} note={`${high('closed')} high priority`} />
          </>
        }
      >
        {/* The page's protagonist, the list, marked on a wrapper whose display is `contents`. A row's menu button carries
            no tooltip, but the view brings its provider so it also stands alone, as in a test. */}
        <div data-protagonist="Tickets" className="contents">
          <Tooltip.Provider delayDuration={300} skipDelayDuration={120}>
            <DataTable
              caption="Tickets"
              noun="tickets"
              title="Every ticket"
              rows={matching}
              columns={columns}
              rowKey={(t) => t.id}
              empty={{ title: 'No tickets yet', body: 'Open one when there is work to track against a service.', action: may.create ? <Button variant="primary" size="sm" icon={<Plus />} aria-haspopup={services.length ? 'dialog' : undefined} onClick={open}>New ticket</Button> : undefined }}
              state={{ sort: f.sort, dir: f.dir, page: f.page }}
              onStateChange={set}
              filtered={isFiltered}
              onClearFilters={clear}
              count={isFiltered ? <>{matching.length} of {rows.length}</> : rows.length}
              toolbar={
                <FilterBar
                  ask={<AskAbout question={isFiltered ? `What do the tickets ${filters} have in common, and why?` : 'What stands out in the tickets, and why?'} />}
                  search={{ value: search, onChange: setSearch, placeholder: 'Search tickets' }}
                  filters={[
                    { key: 'state', label: 'State', value: f.state, onChange: (state) => set({ state, page: '1' }), options: [{ value: 'all', label: 'All' }, ...choices(['open', 'waiting', 'closed'])] },
                    { key: 'priority', label: 'Priority', value: f.priority, onChange: (priority) => set({ priority, page: '1' }), options: [{ value: 'all', label: 'All' }, ...choices(['high', 'normal', 'low'])] },
                  ]}
                  result={isFiltered ? <>{matching.length} of {rows.length}</> : rows.length}
                  onClear={clear}
                />
              }
            />
          </Tooltip.Provider>
        </div>
      </Records>

      <Dialog open={creating} onOpenChange={(open) => { if (!open && making) return; setCreating(open); }}>
        <DialogContent
          title="New ticket"
          description="It starts open. You can move it along once it exists."
          busy={making}
          footer={<><DialogClose asChild><Button variant="ghost" disabled={making}>Cancel</Button></DialogClose><Button variant="primary" busy={making} onClick={create}>Create ticket</Button></>}
        >
          <div className="flex flex-col gap-5">
            {refusal ? <Banner tone="critical" title="Ticket not created">{refusal}</Banner> : null}
            <Field label="Title" required>
              {(p) => <Input {...p} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Rotate the gateway certificate" />}
            </Field>
            <Field label="Service">
              {(p) => <Select {...p} value={draft.service} onValueChange={(service) => setDraft({ ...draft, service })} options={services.map((s) => ({ value: s, label: s }))} />}
            </Field>
            <Field label="Priority">
              {(p) => <Select {...p} value={draft.priority} onValueChange={(priority) => setDraft({ ...draft, priority: priority as Ticket['priority'] })} options={choices(['high', 'normal', 'low'])} />}
            </Field>
            <Field label="Assignee">
              {(p) => <Combobox {...p} value={draft.assigneeId ?? NOBODY} onValueChange={(id) => setDraft({ ...draft, assigneeId: id === NOBODY ? null : id })} options={[{ value: NOBODY, label: 'Nobody' }, ...assignees.map((a) => ({ value: a.id, label: a.name }))]} placeholder="Find a person" />}
            </Field>
            <Field label="Summary" optional>
              {(p) => <Textarea {...p} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} placeholder="What is wrong, and what is known so far" />}
            </Field>
          </div>
        </DialogContent>
      </Dialog>
    </PageFrame>
  );
}
