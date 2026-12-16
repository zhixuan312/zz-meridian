// @vitest-environment node
// A navigation check's own budget stands in for the shared warm figure on the metric and device it names in
// scripts/navigate.ts. Before, the start guide's phone shell was judged against the shared 250 ms while its own budget
// was 300 ms.
import { describe, expect, it } from 'vitest';
import { budgetsOf, limitsFor, type NavigationCheck } from '../scripts/lib/budgets.ts';

const budgets = budgetsOf({});
const check: NavigationCheck = { path: '/a', title: 'A', readySelector: 'main', probe: 'link', controlSelector: 'a', resultSelector: 'h1', budget: { shellMs: { phone: 300 } } };

describe('limitsFor', () => {
  it("a route's own figure replaces the warm one it names, and nothing else", () => {
    expect(limitsFor(budgets, 'phone', check)).toEqual({ shell: 300, data: 1500, interactive: 2000 });
    expect(limitsFor(budgets, 'desktop', check)).toEqual({ shell: 150, data: 500, interactive: 750 });
  });
  it('a route with no check is held to the shared figures', () => {
    expect(limitsFor(budgets, 'phone', undefined)).toEqual({ shell: 250, data: 1500, interactive: 2000 });
  });
});
