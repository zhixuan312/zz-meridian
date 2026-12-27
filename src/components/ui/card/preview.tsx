'use client';

import { ArrowUpRight, MoreHorizontal } from 'lucide-react';
import { Specimen, State, Plane } from '@/system/specimen';
import { TOOLTIP_CONTENT } from '@/components/ui/tooltip';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardFooter, CardHeader } from '.';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const ROWS = [
  ['POST /v1/messages', '612ms'],
  ['GET /v1/search', '188ms'],
  ['POST /v1/embeddings', '241ms'],
];

export default function CardPreview() {
  return (
    <>
      <Specimen label="Default" note="Header, body and an optional footer. The canvas shows around it." stack>
        <Plane>
          <Card className="max-w-md">
            <CardHeader title="Monthly quota" description="Requests used this billing month" actions={<IconButton size="sm" label="More actions" icon={<MoreHorizontal />} />} />
            <CardBody>
              <p className="t-figure t-num">8.2M<span className="unit"> of 10M</span></p>
              <p className="t-caption mt-2">Resets on 1 November</p>
            </CardBody>
            <CardFooter>
              <a className="row-link inline-flex items-center gap-1 font-medium text-ink hover:text-accent-ink" href="#">Billing <ArrowUpRight className="size-3.5" /></a>
            </CardFooter>
          </Card>
        </Plane>
      </Specimen>
      <Specimen label="A description" note="Nothing is drawn for it. A press on the title shows it; a second press, Escape or focus leaving hides it." stack>
        <Plane className="grid gap-4 sm:grid-cols-2">
          <State label="Rest" className="w-full">
            <Card className="w-full">
              <CardHeader title="Monthly quota" description="Requests used this billing month" />
              <CardBody><p className="t-figure t-num">8.2M</p></CardBody>
            </Card>
          </State>
          <State label="Open" className="w-full">
            <div className={`w-fit ${TOOLTIP_CONTENT}`}>Requests used this billing month</div>
            <Card className="w-full">
              <CardHeader title={<span className="underline underline-offset-2">Monthly quota</span>} />
              <CardBody><p className="t-figure t-num">8.2M</p></CardBody>
            </Card>
          </State>
        </Plane>
      </Specimen>
      <Specimen label="Divided" note="A hairline under the head when the body is a list or table that runs edge to edge." stack>
        <Plane>
          <Card className="max-w-md">
            <CardHeader title="Slowest endpoints" description="p95, last 24 hours" divided actions={<Badge tone="warning" dot>1 slow</Badge>} />
            <CardBody flush>
              <ul>
                {ROWS.map(([r, v]) => (
                  <li key={r} className="flex items-center justify-between border-b border-line px-(--card-pad) py-3 text-sm last:border-0">
                    <span className="font-mono text-xs">{r}</span>
                    <span className="t-num font-medium">{v}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </Plane>
      </Specimen>
      <Specimen label="Title cut, and wrapped" note="Beside its actions a long title has no room. Without wrap it is one line cut with an ellipsis, its whole text the heading's title for a pointer; with wrap it takes the lines it needs." stack>
        <Plane className="grid gap-4 sm:grid-cols-2">
          <State label="Without wrap" className="w-full">
            <Card className="w-full">
              <CardHeader title="Requests by region and by model, the last 30 complete days" actions={<IconButton size="sm" label="More actions" icon={<MoreHorizontal />} />} />
              <CardBody><p className="t-figure t-num">4.8M</p></CardBody>
            </Card>
          </State>
          <State label="With wrap" className="w-full">
            <Card className="w-full">
              <CardHeader title="Requests by region and by model, the last 30 complete days" wrap actions={<IconButton size="sm" label="More actions" icon={<MoreHorizontal />} />} />
              <CardBody><p className="t-figure t-num">4.8M</p></CardBody>
            </Card>
          </State>
        </Plane>
      </Specimen>
      <Specimen label="Flush, a table first" note="A flush body clips a table that is its first child, and drops the header row's top border: the card's edge is the table's edge, with no second line under it and no square corner over the card's round one." stack>
        <Plane>
          <Card className="max-w-md">
            <CardBody flush>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>Endpoint</TableHeader>
                    <TableHeader align="right">p95</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ROWS.map(([r, v]) => (
                    <TableRow key={r}>
                      <TableCell><span className="font-mono text-xs">{r}</span></TableCell>
                      <TableCell align="right" numeric>{v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>
        </Plane>
      </Specimen>
      <Specimen label="Interactive" note="Wrapped in its one link by the caller: on hover the border strengthens, a lit edge comes in and the card lifts." stack>
        <Plane className="grid gap-4 sm:grid-cols-2">
          <Card interactive className="p-(--card-pad)">
            <p className="t-caption">Rest</p>
            <p className="t-card mt-1">Northwind Labs</p>
            <p className="t-small mt-0.5 text-ink-2">Enterprise · 642K requests</p>
          </Card>
          <Card interactive className="border-line-strong p-(--card-pad) shadow-raise after:opacity-100">
            <p className="t-caption">Hover</p>
            <p className="t-card mt-1">Halcyon Health</p>
            <p className="t-small mt-0.5 text-ink-2">Enterprise · 391K requests</p>
          </Card>
        </Plane>
      </Specimen>
      <Specimen label="Planes" note="Frame, canvas, surface. The frame is transparent and the canvas is flat; the card is one step from it, told by its fill and a hairline, with no shadow and no lit edge." stack>
        <Plane on="frame" className="p-3">
          <Plane className="p-5">
            <Card className="p-(--card-pad)">
              <p className="t-card">Surface</p>
              <p className="t-small mt-0.5 text-ink-2">On the canvas, on the frame.</p>
            </Card>
          </Plane>
        </Plane>
      </Specimen>
    </>
  );
}
