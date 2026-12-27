'use client';

/**
 * Every kind of control and chart once, on one grid: the page `cli/scripts/specimen.ts` puts into its own copy of the
 * template, draws and captures. It is not a route of the product.
 */
import { Copy, Download, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { BarList } from '@/components/charts/bar-list';
import { ColumnChart } from '@/components/charts/column-chart';
import { CompositionBar } from '@/components/charts/composition-bar';
import { DivergingBars } from '@/components/charts/diverging-bars';
import { Heatmap } from '@/components/charts/heatmap';
import { IntervalTimeline } from '@/components/charts/interval-timeline';
import { RangeStrip } from '@/components/charts/range-strip';
import { Sparkline } from '@/components/charts/sparkline';
import { TrendChart } from '@/components/charts/trend-chart';
import { UptimeBars } from '@/components/charts/uptime-bars';
import { XYLineChart } from '@/components/charts/xy-line-chart';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Delta } from '@/components/ui/delta';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MENU_CONTENT, MENU_ITEM } from '@/components/ui/menu';
import { Progress } from '@/components/ui/progress';
import { RadioGroup } from '@/components/ui/radio-group';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tab, TabList, Tabs } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { AXIS_FORMATTERS, formatCompact, formatDuration, formatPercent } from '@/lib/format';
import { formatShortDate } from '@/lib/format-date';
import { demoHeatmap, demoSeries, ENDPOINTS, REGIONS } from '@/system/fixtures/company';
import { DEMO_NOW, SERVICES } from '@/system/fixtures/sample';

const { current: month, previous: before } = demoSeries('30d'), week = month.slice(-7), dates = month.map((d) => d.date);
const ROWS = [
  ['Parallax AI', 'Enterprise', 'positive', 'Active', 412_800, 0], ['Northwind Labs', 'Scale', 'accent', 'On trial', 188_200, 2], ['Halcyon Health', 'Scale', 'warning', 'Past due', 96_400, 5],
  ['Atlas Freight', 'Starter', 'critical', 'Suspended', 41_000, 9], ['Mosaic Learning', 'Starter', 'positive', 'Active', 18_700, 14],
] as const;
const CHANGES = [['Enterprise', 8.4], ['Scale', 3.1], ['Starter', -4.6], ['Trial', -1.2]] as const;
const RUNS = [
  { key: 'build', label: 'Build', runs: [{ from: '2026-10-01T09:00:00Z', to: '2026-10-01T09:12:00Z', tone: 'neutral' as const, label: 'Build 4821' }, { from: '2026-10-01T09:34:00Z', to: '2026-10-01T09:44:00Z', tone: 'neutral' as const, label: 'Build 4822' }] },
  { key: 'checks', label: 'Checks', runs: [{ from: '2026-10-01T09:12:00Z', to: '2026-10-01T09:26:00Z', tone: 'neutral' as const, label: 'Checks 4821' }, { from: '2026-10-01T09:44:00Z', to: '2026-10-01T09:50:00Z', tone: 'critical' as const, label: 'Checks 4822' }] },
  { key: 'release', label: 'Release', runs: [{ from: '2026-10-01T09:26:00Z', to: '2026-10-01T09:33:00Z', tone: 'warning' as const, label: 'Release 10%' }] },
];
const points = (n: number) => (n === 0 ? '0' : `${n > 0 ? '+' : '\u2212'}${Math.abs(n).toFixed(1)}`);

function Part({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader title={title} />
      <CardBody className="flex min-w-0 flex-1 flex-col">{children}</CardBody>
    </Card>
  );
}
const Stack = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-5">{children}</div>;
/** One role of the type: what it is called and how it is set, then the words. `learn show` fills in the brand's own weight and measures the size. */
const Set = ({ role, weight, children }: { role: string; weight: string; children: ReactNode }) => (
  <div className="grid items-baseline gap-x-6 gap-y-1 border-t border-line py-3.5 first:border-0 first:pt-0 last:pb-0 lg:grid-cols-[11rem_minmax(0,1fr)]">
    <p className="t-caption">{role}<span className="t-num ml-2 text-ink-2"><span data-size-of />{weight}</span></p>
    <div data-set className="min-w-0 truncate">{children}</div>
  </div>
);
const Corner = ({ name, value, className }: { name: string; value: string; className: string }) => (
  <div className="flex items-center gap-4"><div aria-hidden className={cn('size-14 shrink-0 border-t border-l border-line-control bg-surface-sunk', className)} /><p className="text-sm">{name}<span className="t-caption block">{value}</span></p></div>
);
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

export default function Sheet() {
  return (
    <main data-specimen className="grid grid-cols-1 gap-4 bg-ground p-3 lg:grid-cols-6 lg:p-6">
      <Part title="Type" className="lg:col-span-4">
        <Set role="Page title" weight="{{weight-title}}"><p className="t-page">Revenue this quarter</p></Set>
        <Set role="Figure" weight="{{weight-figure}}"><p className="t-figure t-num">$1,284,900</p></Set>
        <Set role="Card title" weight="{{weight-card}}"><p className="t-card">Customers who paid</p></Set>
        <Set role="Text" weight="400"><p className="t-body">Three plans grew, and one stayed where it was.</p></Set>
        <Set role="Label" weight="{{weight-label}}"><p className="t-eyebrow">Last 30 days</p></Set>
        <Set role="Caption" weight="400"><p className="t-caption">Updated 4 minutes ago</p></Set>
      </Part>
      <Part title="Corners" className="lg:col-span-2">
        <div className="flex flex-1 flex-col justify-between gap-5">
          <Corner name="Control" value="{{radius-control}}" className="rounded-tl-md" />
          <Corner name="Card" value="{{radius-card}}" className="rounded-tl-lg" />
          <Corner name="Tag" value="{{radius-tag}}" className="rounded-tl-tag" />
          <Corner name="End of a bar" value="{{radius-mark}}" className="rounded-tl-mark" />
        </div>
      </Part>

      <Part title="Buttons" className="lg:col-span-2">
        <Stack>
          <Row><Button variant="primary" icon={<Plus />}>Create</Button><Button icon={<Download />}>Export</Button><Button variant="ghost">Cancel</Button></Row>
          <Row><Button size="sm" variant="primary">Save</Button><Button size="sm">Edit</Button><Button size="sm" disabled>Locked</Button></Row>
          <Segmented label="Period" value="30d" onChange={() => {}} options={[{ value: '7d', label: '7D' }, { value: '30d', label: '30D' }, { value: '90d', label: '90D' }, { value: 'all', label: 'All' }]} />
          <p className="text-sm text-ink-2">Every key is listed <a href="#" className="link">in the console</a>.</p>
        </Stack>
      </Part>
      <Part title="States" className="lg:col-span-2">
        <Stack>
          <Row><Badge>Draft</Badge><Badge tone="accent">New</Badge><Badge tone="positive">Active</Badge><Badge tone="warning">Past due</Badge><Badge tone="critical">Failed</Badge></Row>
          <Row><Delta value={0.057} /><Delta value={-0.124} /><Delta value={0.02} intent="neutral" /></Row>
          <Progress label="Seats" value={18} max={20} valueLabel="18 of 20" />
          <Progress label="Rollout" value={64} tone="warning" />
        </Stack>
      </Part>
      <Part title="Choices" className="lg:col-span-2">
        <Stack>
          <Tabs defaultValue="overview"><TabList aria-label="Record"><Tab value="overview">Overview</Tab><Tab value="activity">Activity</Tab><Tab value="access">Access</Tab></TabList></Tabs>
          <Row><Checkbox label="Email me" defaultChecked /><Checkbox label="Weekly digest" /></Row>
          <RadioGroup aria-label="Retention" defaultValue="30" options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
          <Switch label="Two-person approval" defaultChecked />
        </Stack>
      </Part>

      <Part title="Fields" className="lg:col-span-4">
        <div className="grid gap-5 lg:grid-cols-2">
          <Field label="Key name" hint="Shown in logs and in the activity feed.">{(p) => <Input {...p} defaultValue="production-signing" />}</Field>
          <Field label="Region" hint="Where requests with this key are served.">{(p) => <Select {...p} defaultValue="eu" options={[{ value: 'eu', label: 'eu-west-1' }]} />}</Field>
          <Field label="Monthly budget" error="Enter an amount above zero.">{(p) => <Input {...p} defaultValue="0" />}</Field>
          <Field label="Find a customer">{(p) => <SearchInput {...p} value="" onValueChange={() => {}} placeholder="Search customers" />}</Field>
        </div>
      </Part>
      <Part title="Menu and people" className="lg:col-span-2">
        <Stack>
          <div className={cn(MENU_CONTENT, 'w-full')}>
            <div className={MENU_ITEM}><Copy />Copy link</div>
            <div data-highlighted className={MENU_ITEM}><Download />Export as CSV</div>
            <div className="-mx-1 my-1 h-px bg-line" />
            <div className={cn(MENU_ITEM, 'text-critical-ink [&_svg]:text-critical-ink')}><Trash2 />Delete</div>
          </div>
          <Row>{['Maya Chen', 'Jonas Weber', 'Amara Okafor', 'Lucas Moreau', 'Priya Natarajan', 'Hana Sato'].map((n) => <Avatar key={n} name={n} />)}</Row>
        </Stack>
      </Part>

      <Card className="overflow-hidden lg:col-span-6">
        <CardHeader title="Table" />
        <CardBody flush>
          <Table caption="Customers">
            <TableHead><tr><TableHeader grow>Customer</TableHeader><TableHeader hideBelow="md">Plan</TableHeader><TableHeader hideBelow="sm">Status</TableHeader><TableHeader hideBelow="lg">Last 14 days</TableHeader><TableHeader align="right" sort="desc" onSort={() => {}}>Revenue</TableHeader></tr></TableHead>
            <TableBody>
              {ROWS.map(([name, plan, tone, state, revenue, from]) => (
                <TableRow key={name}>
                  <TableCell truncate><span className="flex min-w-0 items-center gap-2.5"><Avatar name={name} size="sm" /><a href="#" className="row-link truncate font-medium">{name}</a></span></TableCell>
                  <TableCell hideBelow="md" className="text-ink-2">{plan}</TableCell>
                  <TableCell hideBelow="sm"><Badge tone={tone}>{state}</Badge></TableCell>
                  <TableCell hideBelow="lg"><div className="w-28"><Sparkline values={month.slice(from, from + 14).map((d) => d.requests)} color="neutral" /></div></TableCell>
                  <TableCell numeric>${revenue.toLocaleString('en-US')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardBody>
      </Card>

      <Card className="lg:col-span-6">
        <CardHeader title="Notices" />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-2">
            <Banner tone="accent" title="Exports are ready in the new format">Old files stay where they are.</Banner>
            <Banner tone="positive" title="The incident is closed">No data was lost.</Banner>
            <Banner tone="warning" title="Latency is above its target">Traffic is moving to another region.</Banner>
            <Banner tone="critical" title="A production key expires in 2 days">Requests signed with it will fail.</Banner>
          </div>
        </CardBody>
      </Card>

      <Part title="Trend" className="lg:col-span-4">
        <TrendChart label="Requests a day" height={232} dates={dates} series={[{ key: 'now', label: 'This period', values: month.map((d) => d.requests), kind: 'area' }, { key: 'last', label: 'The period before', values: before.map((d) => d.requests), kind: 'dashed' }]} />
      </Part>
      <Part title="Parts of a whole" className="lg:col-span-2">
        <CompositionBar label="Requests by region" format={formatCompact} parts={[...REGIONS.map((r) => ({ label: r.label, value: r.value })), { label: 'sa-east-1', value: REGIONS[3]!.value * 0.8 }, { label: 'me-south-1', value: REGIONS[3]!.value * 0.6 }]} />
      </Part>

      <Part title="Columns" className="lg:col-span-3">
        <ColumnChart label="Requests by endpoint" height={220} format={formatCompact} axisFormat={AXIS_FORMATTERS.count} highlight={ENDPOINTS[0]!.route} columns={ENDPOINTS.slice(0, 5).map((e, i) => ({ key: e.route, label: ['chat', 'search', 'vectors', 'pages', 'files'][i]!, value: e.requests }))} />
      </Part>
      <Part title="Stacked columns" className="lg:col-span-3">
        <ColumnChart label="Requests by region" height={220} axisFormat={AXIS_FORMATTERS.count} format={formatCompact} dates={week.map((d) => d.date)} parts={REGIONS.slice(0, 3).map((r, i) => ({ key: r.label, label: r.label, color: ([1, 2, 3] as const)[i]! }))} columns={week.map((d) => ({ key: d.date, label: formatShortDate(d.date), values: REGIONS.slice(0, 3).map((r) => (d.requests * r.value) / REGIONS.reduce((n, x) => n + x.value, 0)) }))} />
      </Part>

      <Part title="Ranking" className="lg:col-span-2"><BarList label="Requests by region" items={REGIONS.map((r) => ({ key: r.label, label: r.label, value: r.value }))} highlight={REGIONS[0]!.label} highlightLabel="The largest" format={formatCompact} /></Part>
      <Part title="Above and below" className="lg:col-span-2"><DivergingBars label="Change by plan, in points" items={CHANGES.map(([label, value]) => ({ key: label, label, value }))} order="given" format={points} /></Part>
      <Part title="Ranges" className="lg:col-span-2"><RangeStrip label="Latency by endpoint" items={[{ key: 'a', label: 'messages', from: 180, to: 391 }, { key: 'b', label: 'search', from: 90, to: 142 }, { key: 'c', label: 'files', from: 210, to: 512 }, { key: 'd', label: 'images', from: 320, to: 480 }]} format={(n) => formatDuration(n)} references={[{ value: 350, label: 'Target' }]} /></Part>

      <Part title="By hour" className="lg:col-span-6"><Heatmap label="Requests by weekday and hour" values={demoHeatmap()} format={formatCompact} /></Part>

      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
        <Part title="Runs" className="flex-1"><IntervalTimeline label="What ran, 09:00 to 10:00" rows={RUNS} start="2026-10-01T09:00:00Z" end="2026-10-01T10:00:00Z" now="2026-10-01T09:50:00Z" tick={(iso) => iso.slice(11, 16)} /></Part>
        <Part title="Ninety days"><UptimeBars label={`${SERVICES[3]!.name} over 90 days`} days={SERVICES[3]!.days} uptime={SERVICES[3]!.uptime} end={DEMO_NOW} /></Part>
      </div>
      <Part title="A measure over a number" className="lg:col-span-3"><XYLineChart height={260} label="Share answered within each latency" series={[{ key: 'served', label: 'Answered within', points: [20, 40, 60, 80, 100, 120, 160, 200, 250, 300, 400, 600].map((x) => ({ x, y: Math.min(0.995, 1 - Math.exp(-x / 90)) })) }]} xLabel="Latency, ms" yLabel="Share of requests" xFormat={(n) => `${n} ms`} format={(n) => formatPercent(n, 1)} curve="step" references={[{ x: 250, label: 'Target' }]} /></Part>
    </main>
  );
}
