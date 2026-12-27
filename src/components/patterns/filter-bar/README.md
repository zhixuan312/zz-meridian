# Filter bar

Search, filters and view controls for one list, in one row; on phones the filters move behind a Filters button, and filters an agent set stay marked as the agent's until a person changes them.

Status: beta

## Anatomy

1. **Search**: a small Search input, never under 160px, up to 256px wide under a pointer and 288px elsewhere once the bar is 52rem (728px), the row's remaining width below that; `/` focuses it from anywhere.
2. **Filters**: one small Select per dimension, its name inside the trigger in `ink-3` ("Status All"). A filter that is on takes `accent-tint` with an `accent-line` outline, so the reader sees at once what narrows the list.
3. **Clear**: a ghost button, shown only while something is filtered.
4. **Result**: a quiet count of what passes ("5 of 240"), `text-sm` `ink-2`, at the row's end once the bar is 60rem (840px). In a Data table with a title and a `count` it is not drawn: the count stands beside the title.
5. **View controls** (optional): a Segmented control or a menu, after the filters.
6. **Filters button** (phones, and any bar under 24rem): icon-only, 44px, accessible name "Filters", with a count of the filters set on an `accent` disc (the search is not one of them); it opens a Sheet holding each filter as a Field, the view controls, what acts on the list as filtered (`carried`, such as its export), Clear filters and Show results.
7. **Ask** (optional, `ask`): an `AskAbout` that hands the filtered list to an agent. In an embed it stays in the bar at every width, beside the Filters button on a narrow one: handing the list over is not a filter, so it never moves into the sheet. On the console it draws nothing, and its question is in the assistant's panel.
8. **Provenance line** (when `setBy`): the Agent mark (small), "Set by Claude · these filters came from the assistant", and Clear.

## Variants

| Variant | Use |
|---|---|
| Search only | A short list: one search field |
| Search and filters | The default for a log or a directory |
| With view | When the same rows can be seen as a table or a chart |
| Set by an agent | The view was opened by an agent's tool call with filter arguments |

## Sizes

Every control is `control-sm` (32px; 28px under a pointer and compact), 8px apart. Under a pointer the controls stand together at the row's end; elsewhere they start it. The bar sits in a Data table's title row or toolbar band, or directly above a list.

## States

| State | What changes |
|---|---|
| Rest | Every filter on its first option ("All") |
| A filter on | That trigger takes `accent-tint` and `accent-line`; Clear appears; the phone count rises |
| Focus | Each control's own ring |
| Set by an agent | The provenance line under the row, until any filter or the search changes |
| No results | The list below shows its filtered-out empty state; the bar does not change |

## Behaviour

- Changing any filter or the search sets the page back to 1 and removes the agent mark.
- Clear returns every filter to its first option and empties the search, in one write.
- The bar holds no state: the page owns it, usually in the address (`useQueryState`), so the filtered view is a link.

## Surfaces

- **Console**: one row.
- **Mobile**: once the bar is narrower than 52rem (728px), search and the Filters button share one row, with Search taking the remaining width; the Sheet rises from the bottom with Show results as its primary action. Under 24rem (336px) of the bar's own width the Filters button is icon-only even in a wider window: with its label one row needs about 314px, so a 280-336px bar — the console with the assistant open a little over 1030px — pushed Ask out. Under 20rem (280px) the search takes a line of its own and Filters and Ask share the line under it: one row needs 275px for the search's floor, the icon-only Filters button and Ask, which a 320px phone's bar and a 1024px window with the assistant open do not give it, while a 360px phone's bar does. The bar reads its OWN width (a container query), not the window's, because the rail, a split row, the assistant's column and an embed all narrow the bar without narrowing the window: 52rem keeps the search and the filters on one row, 60rem also shows the result count, 24rem folds the Filters label and 20rem wraps. One rem is 14px here, so these are 728px, 840px, 336px and 280px.
- **Embed**: inline views show no bar (the tool's arguments are the filters, named in the title); fullscreen shows the full bar with the provenance line.

## Agents

Filter names match tool arguments (`status`, `method`, `region`, `q`), so an agent that calls `meridian_requests { status: "5xx" }` opens the same view a person would build. The fullscreen embed takes its filters as set by Claude and shows the provenance line until the person first changes a filter or the search, which writes `by=you` to the address; on the console the line shows when the address carries `by`, and that change removes it.

## Accessibility

- Each Select is named by its filter ("Status"); the search field is named by its placeholder's purpose.
- The phone Filters button states the count in its text, not only on the disc.

## Content

- Filter names are the dimension, singular: "Status", "Region". The off option is "All".
- The search placeholder says what it searches when it fits ("Search requests").

## Do and do not

- Do keep three filters or fewer in the row; more belong in the Sheet on every width.
- Do not invent a filter the data cannot answer; do not use a filter as navigation.

## Implementation

```tsx
<FilterBar
  search={{ value: f.q, onChange: (q) => set({ q, by: '', page: '1' }), placeholder: 'Search requests' }}
  filters={[{ key: 'status', label: 'Status', value: f.status, onChange: (status) => set({ status, by: '', page: '1' }), options: [{ value: 'all', label: 'All' }, …] }]}
  result={<>{matching.length} of {rows.length}</>}
  setBy={f.by || undefined}
  onClear={clear}
/>
```

Props: `search`, `filters` (`key`, `label`, `value`, `options`, `onChange`), `view`, `result`, `ask`, `carried`, `setBy`, `onClear`, `className`.
