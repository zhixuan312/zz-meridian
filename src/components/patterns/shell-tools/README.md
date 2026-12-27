# Shell tools

The shell tools are the console's global controls, search with commands (⌘K) and the alerts, kept one press away while the page scrolls: in the rail under a pointer, in the top bar under a finger.

Status: beta

## Anatomy

In the rail, under a pointer (a mouse in a window from 1024px):

1. **Search row** (`SearchRow`): a row as high and as wide as a place, under the product's sign, with a search icon, the word Search and the palette's key at its end, ⌘K on an Apple keyboard and Ctrl K on any other (`usePaletteKey()`). It opens the Command palette. In the compact rail, 76px wide up to 1123px, it is the icon alone.
2. **Alerts** (`<ShellTools rail />`): a bell at the rail's foot, a 32px square beside the person in the side bar and a mark above them in the compact rail.

In the top bar, under a finger or in a window under 1024px:

1. **Search pill**: a 36px pill with the same icon, word and key. It is not drawn below 744px, where a phone's More lists every place.
2. **Alerts**: a 36px round button with the bell.

In both:

1. **Count**: how many alerts are new, `on-accent` on a 16px `accent` disc at the bell's top right, ringed in `ground` in the top bar and with no ring in the rail; 99+ past 99. With nothing new there is no disc.
2. **Alerts panel** (`AlertsPanel`): a head ("Alerts", the new count, Mark all read), then one row per alert (a status dot, the title, one line of detail, the time), each a link to where the alert is handled. Empty: "Nothing needs you right now." In the rail it is a 352px popover, above the bell in the side bar and to its right in the compact rail. In the top bar it is the same popover under the bell from 1024px, and a Dialog below that, with Mark all read in its head: a sheet from the foot under 640px, centred from there.

## Composition

Kbd, Popover, Dialog, Status dot and Tooltip. `AppShell` takes both forms: `tools` for `PageFrame`'s top bar, `alerts` for the rail's foot, and the Rail draws the Search row itself. The top bar's two controls are glass: `surface` at 60% with `backdrop-blur-md` and a `line-strong` hairline. The rail's have no box: `fill-hover` comes in under the pointer.

`RailTip` names a mark of the compact rail in a tooltip beside it, and `useRailForm()` answers which form the window draws, for what CSS cannot decide. The Rail uses both.

## States

| State | Search in the top bar | Alerts in the top bar | In the rail |
|---|---|---|---|
| Rest | text `ink-3` | icon `ink-2` | Search's word `ink-2`, both icons `ink-3` |
| Hover | border `line-control` at 40%, text `ink-2` | icon `ink` | `fill-hover` behind, the word and the bell `ink` |
| Pressed | `press`: 1px down | same | same |
| Focus | 2px `accent` outline | same | same; in the compact rail the tooltip says the name |
| New alerts | — | the count; the name says it too | same |
| Open | — | icon `ink`; the panel comes in over `dur-enter` | the bell on `fill-active` |
| An alert opened | — | it is read: its title drops to `ink-2`, its dot stops pulsing, the count falls | same |

The top bar itself is clear at rest and turns to glass (`ground` at 72%, `backdrop-blur-xl`, a `line` hairline) once the page title scrolls out, over `dur-enter`.

## Data

- `alerts`: `{ id, title, detail?, at, href, tone, unread? }[]`: what needs a person, where they act on it. The live incident leads. Each alert's dot names its tone in words (`TONE_WORD`), since no word beside it says what kind of thing it is. An alert may name its `group` — "Incidents", "Verifications" — and the panel then draws one heading per kind, in the order the kinds first appear, each with its own unread count ("Incidents · 1 new"). The bell's own name still states the total, and Mark all read still covers the panel. A product works them out from reads, never types them: the sample's `readAlerts()` in `src/logic/alerts.ts` tells each unresolved incident, the customers past due in one alert (by name when there is one), how many verifications are failing and each high-priority ticket nobody has, by the same functions its pages use, and links each to the page that handles it. A kind that cannot be read is left out; a person with no session is told nothing. The layout passes the read's promise to a component that resolves it behind its own boundary, so the shell does not wait; until it settles, and when it fails, the tools are drawn with no alert.
- `now`: required, the data's clock (the time of the read that told the alerts, so no alert is later than it) and never the browser's, so "36 min ago" reads the same on the server and in the browser.
- `<ShellTools rail />` draws the alerts alone, in the rail's form.
- Read state is kept for the session: the ids of the alerts opened in this tab are in session storage under `<slug>.alerts-read`, so a reload keeps them read. Wire it to your store to keep it across tabs and visits.

## Surfaces

- **Console**, under a pointer: both are in the rail, and the top bar holds neither.
- **Under a finger**, or in a window under 1024px: both are in the top bar. When the bar itself is under 40rem (a small tablet, or a canvas the assistant column has narrowed), the pill folds to its 36px icon and the key hint goes; the bar is a container, so the window width does not decide it. On a touch screen the key hint is never drawn.
- **Mobile**: below 744px the top bar holds the alerts and, where there is an assistant, Ask. Search is behind the phone bar's More.
- **Embed**: absent.

## Agents

Not applicable.

## Accessibility

- Search's name begins with "Search" in every form: the word alone where only its icon is drawn, the word and its key where the key is drawn ("Search ⌘K"); the alerts button is named with its count ("Alerts, 1 new").
- The disc is never the only signal: the name carries the count.

## Content

- The bell's title, or its tooltip in the compact rail, names the control and the count: "Alerts, 1 new".

## Do and do not

- Do keep the top bar and the rail to these global tools. Page actions live in the masthead.
- Do not add a third tool without removing one; the top bar holds two controls at phone width, Ask and the alerts.
- Do link every alert to the page that handles it; an alert with nowhere to go is a toast.

## Implementation

```tsx
import { ShellTools } from '@/components/patterns/shell-tools';

<AppShell rail={<Rail nav={nav} />} tools={<ShellTools alerts={alerts} now={updatedAt} />} alerts={<ShellTools alerts={alerts} now={updatedAt} rail />} assistant={assistant}>{children}</AppShell>
```

Props: `ShellTools`: `alerts`, `now` and the rail's form. `AlertsPanel`: `alerts`, `now`, `read` (the ids opened), `onOpen`, `onMarkAll` and `bare` (the list alone, for a sheet that draws the head). `SearchRow`: every native button attribute. `RailTip`: `on`, `name` and its trigger.
