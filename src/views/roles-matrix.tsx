import { memo } from 'react';
import { Check } from 'lucide-react';
import { CardHeader } from '@/components/ui/card';
import { ACTIONS, FEATURES } from '@/data/features';
import { ADD_ONS, MAIN_ROLES, whoCan, type AddOn, type MainRole } from '@/data/roles';
import type { ProtectedNeed } from '@/lib/collection';

/**
 * The Roles & access matrix: which role may reach each page and run each action, read off the same tables the gates
 * read. The columns, the rows and every tick are generated — no role is listed here and no grant is written here — so
 * the table a person reads and the answer a page gives cannot disagree: editing `src/data/roles.ts` or
 * `src/data/features.ts` edits this section. The section's description is the only prose.
 */

/** Every column, in the table's own order: the four main roles, then the add-ons. */
const COLUMNS: readonly (MainRole | AddOn)[] = [...MAIN_ROLES, ...ADD_ONS];
/** One row: what a person meets on the page, the need behind it, and the columns whose own grants satisfy that need. */
type Row = { label: string; needs: ProtectedNeed; ticked: (MainRole | AddOn)[] };
/** The section's name, so its heading and its label cannot drift apart. */
const TITLE = 'Roles & access';

/**
 * The matrix's rows, in the tables' own order: every feature a grant guards — a `public` one is guarded by nothing, so
 * it has no row to show — then every action, each carrying the columns `whoCan` answers with. A column is ticked where
 * that role's own grants satisfy the whole need, which is the same test the gate behind the page makes.
 */
export function matrixRows(): Row[] {
  const features = Object.values(FEATURES).flatMap((feature) => (feature.needs === 'public' ? [] : [{ label: feature.title, needs: feature.needs }]));
  const actions = Object.values(ACTIONS).map((action) => ({ label: action.label, needs: action.needs }));
  return [...features, ...actions].map((row) => ({ ...row, ticked: whoCan(row.needs) }));
}

/** One cell: a tick where the column satisfies the need, a quiet dash where it does not, and the word either way. */
function Tick({ on }: { on: boolean }) {
  return on ? (
    <>
      <Check aria-hidden className="inline size-4 text-accent-ink" />
      <span className="sr-only">Allowed</span>
    </>
  ) : (
    <>
      <span aria-hidden className="text-ink-3">–</span>
      <span className="sr-only">Not allowed</span>
    </>
  );
}

/**
 * The section as the Members page shows it. It sits inside that page's own `<Stack>` and takes the page's gate with it,
 * so it asks nothing a second time; at a phone's width the table scrolls inside its own frame rather than widening the
 * page, and the fade at the cut edge says there is more this way. It takes no props and reads only constant tables, so
 * it is drawn once: the page around it redraws on each keystroke of its sheets.
 */
export const RolesMatrix = memo(function RolesMatrix() {
  const rows = matrixRows();
  return (
    <section aria-label={TITLE} className="card min-w-0 overflow-hidden">
      <CardHeader title={TITLE} description="Which role may reach each page and run each action, read off the tables the console asks." divided />
      <div className="scroll-fade-x overflow-x-auto">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Roles and what each may reach or do</caption>
          <thead>
            <tr>
              <th scope="col" className="h-9 border-b border-line bg-surface-sunk px-(--card-pad) text-left text-xs font-medium text-ink-3">
                Page or action
              </th>
              {COLUMNS.map((role) => (
                <th key={role} scope="col" className="h-9 border-b border-line bg-surface-sunk px-4 text-center text-xs font-medium whitespace-nowrap text-ink-3">
                  {role}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="[&>*]:border-b [&>*]:border-line last:[&>*]:border-0">
                <th scope="row" className="h-(--row-height) px-(--card-pad) text-left font-medium whitespace-nowrap text-ink">
                  {row.label}
                </th>
                {COLUMNS.map((role) => (
                  <td key={role} className="h-(--row-height) px-4 text-center">
                    <Tick on={row.ticked.includes(role)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
