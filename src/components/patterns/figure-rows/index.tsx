import type { ReactNode } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/card';

/**
 * A named group of figures as the rows of one card: each row a figure, its name and one line. The figures are Metric
 * tiles, so one part states a figure on every page; inside this card they are drawn as rows on every size
 * (src/styles/base.css, `[data-figure-rows]`), the name and its line on the card's inset and the figure at the row's end,
 * every row one height. A single figure is never a card of its own. How a figure is counted is the tile's `hint`, which a
 * press on its name shows, so no row carries a mark.
 */
export function FigureRows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        <div data-figure-rows>{children}</div>
      </CardBody>
    </Card>
  );
}
