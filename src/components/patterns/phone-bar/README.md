# Phone bar

The floating navigation capsule below 744px: the current workspace's pages and More, with a lens that moves between them and a More sheet that holds the rest of the workspace.

Status: beta

## Anatomy

1. **Capsule**: one glass pill, 64px high, `radius-pill` (round in this look), 16px from the left, right and bottom edges (lifted by the home indicator when one is reported), floating above the page content. The page scrolls underneath it.
2. **Places**: up to four page places, each an icon and its name. Names cut with an ellipsis when they do not fit.
3. **More**: always the last place, with an ellipsis icon and the name "More". A small dot sits on it while a page with a count is hidden inside More.
4. **Lens**: an accent-tinted pill behind the places that leaves at the press, swells slightly and settles under the destination; it can be held and dragged across the capsule.
5. **More sheet**: the product's name as its title; a row of workspace names across the top when the person may open pages in more than one workspace; the current workspace's pages in their navigation groups; then the install row, the account with View as beside it, the appearance menu and Sign out.

## Composition

`Sheet`, `SheetContent`, `SheetTrigger`, `Menu` and its radio items, `Avatar`, `AppearanceMenu`, links from `next/link`, and the `InstallRow` pattern at the foot of More and in the rail's workspace menu. Glass styles are in `base.css` and read the `glass-*` tokens.

## Variants

| Variant | Places |
|---|---|
| Default | The first four top-level pages in navigation order; the fourth is the last top-level page opened from More in this workspace when there is one, otherwise the fourth starting place; then More |
| `bar: true` marked | Marks choose the starting places: the first four marked pages the person may open, in navigation order, take places 1-4; unmarked top-level pages fill the rest in navigation order. The fourth is the last top-level page opened from More, marked or not, when there is one |
| Fewer than four pages | As many places as the workspace has pages the person may open, then More |

## Sizes

The capsule is 64px high (`h-16`) with a 4px inside inset (`p-1`); the dock is 16px from each side and the bottom. Each place is at least 44px in both directions, with a 22px icon (`size-5.5`) and a `text-2xs` label. The More sheet pages and account rows are 44px high (`h-11`); the account, View as, appearance and Sign out controls are 44px square or wide.

A place's label stands whole up to the place's own width less its 1px side padding: **68px of text at 390px**, where each of the five places is 70px wide, and **62px at 360px**, where each is 64px wide, measured in the bar's 12px medium type. A name longer than that ends in an ellipsis on the bar and stands whole in More.

## States

| State | What changes |
|---|---|
| Rest | Glass capsule with the lens under the page in view |
| Pressed | The lens leaves at the press; the tab being opened keeps the pointer until the page arrives (`--dur-enter`, `--ease-spring`) |
| Selected / current | The lens sits under the place; the icon and label take `--glass-in` and the accent icon colour (`--glass-ac`) |
| Child page | Its parent's place is lit instead when the parent has a place |
| Off the bar | More is lit; a hidden page with a count adds the dot on More |
| Held / dragging | The lens scales (`scale 1.1 1.2`) and takes the held glass (`--glass-held`); passed-over places sit under the lens; releasing opens that place or More |
| Released to More | The sheet opens with the lens on More |
| Reduced motion | The lens jumps to the destination with no swell; place transitions are removed |
| Reduced transparency / more contrast | The capsule becomes an opaque `--surface-raised`; the blur and sheen are removed |

## Data

`barSlots(nav, path, last)` computes the places for one address. Marks (`bar: true`) choose the starting places, not a closed pool: the first four marked items in `nav` (which already holds only the pages the person may open, in navigation order) take places 1-4; with fewer marks, unmarked top-level items fill the rest in navigation order; with no mark the first four top-level items do. A page the person may not open is not in `nav`, so it is skipped and never leaves a hole. Places 1-3 never move; place 4 is the stored `last` page when it is a top-level item outside the first three, marked or not, otherwise the fourth starting place. The lit place is the current entry when it has a place, else its parent when the parent has a place, else More. `here` is the longest entry the address falls under. The fourth place is stored in `localStorage` under `meridian.bar.<workspace id>` and is written only when a top-level page, marked or not, is opened from More; a child page does not change it.

## Behaviour

- Pressing a place opens its page. Pressing the place of the page already open scrolls the scroll region back to the top.
- The fourth place changes only when a top-level page, marked or not, is opened from More, and each workspace keeps its own. A workspace with at least four pages the person may open always shows four plus More; one with fewer shows the ones it has.
- A workspace in More's names row opens that workspace's first page (its home when the person may open it, else its first permitted page). A workspace with no page the person may open is not listed.
- A page reached by a link from a card or search switches both the rail and the bar to its workspace; Back switches both back, because both follow the address.
- The capsule can be dragged: the lens follows the finger, scales while held, and releasing over a place navigates there; releasing over More opens the sheet. A release that navigates goes through the shell's leave guard, so a form with unsaved changes asks first and staying leaves the lens where it was.
- While the page changes the bar stays over it, drawn as it is; the page area fades under it (the Shell's Behaviour).
- More lists one workspace at a time. With more than one workspace the names row sits at the top, and the sheet's height follows the pages of the workspace it lists; with more than 16 pages between the workspaces, the sheet under 640px is 88dvh high whatever it lists, and the pages' area is never under 360px.
- More closes on choosing a page, on Escape, on pressing outside, on choosing the current page, and on any change of address while it is open (Back, or Leave in the unsaved-changes question), even when the change did not come from a link in the sheet. It closes too when the window reaches 744px, where the bar is not drawn.

## Surfaces

- **Console (744px and wider)**: hidden; the rail takes its place, compact to 1123px and the side bar from 1124px.
- **Mobile (below 744px)**: as specified. The bar holds places only: Ask and the alerts are in the top bar, Search is what More lists, and the page's main action stands in its list's head or floats above the bar's end (Shell).
- **Embed**: not shown.
- **Preview**: `form="phone"` draws the bar whatever the window's width is, as the rail's `form` does; a product leaves it unset.

## Agents

Not applicable: the bar is purely presentational navigation, and agents read and write through their own surfaces.

## Accessibility

- The bar is a navigation landmark named "Main"; each place is a link or, for More, a button, and the current place carries `aria-current="page"` (More carries `aria-current="true"` when the page is off the bar).
- The lens is `aria-hidden`; every place's icon and name is real text in the link, so nothing that can be pressed is hidden from assistive technology.
- The More sheet is a modal dialog named by the product's name; focus returns to More when it closes.
- Labels are `--glass-in` on the lit place and `--glass-in2` on the rest, at least 5:1 against the glass over the darkest content under it, in both themes (`src/lib/contrast-pairs.ts`): 16.89:1 lit and 11.49:1 at rest in dark.
- Every press target in the capsule and the sheet is at least 44px.

## Content

- Place names are the navigation items' labels, never shortened by hand. A name of up to 68px at 390px (62px at 360px) stands whole; a longer one ends in an ellipsis on the bar and stands whole in More.
- More is always "More"; the sheet's account actions read "View as", "Sign out" and "Install <product name>".

## Do and do not

- Do mark the pages that belong on the bar with `bar: true` when a product's first four top-level pages are not the ones a phone's thumb should reach first. Marks choose the starting places, not a closed pool: the first four marked pages take places 1-4, and unmarked top-level pages fill the rest in navigation order.
- Do keep the bar at four page places plus More while the workspace has four pages the person may open; places 1-3 never move and the fourth is the last top-level page opened from More, marked or not.
- Do not add a scrolling bar or a sixth place.
- Do not show a workspace with no page the person may open.

## Implementation

```tsx
import { PhoneBar, type BarWorkspace } from '@/components/patterns/phone-bar';

<PhoneBar
  nav={currentWorkspaceNav}
  all={workspaces /* { id, label, href, active, nav } */}
  path={pathname}
  user={{ name: 'Maya Chen', role: 'Owner' }}
  viewAs={viewAs}
/>
```

Props: `nav`, `all`, `path`, `user` (`null` while the session is still being found out: a skeleton in More), `signOut` (a route, `/sign-in` unless told, a function, or `null` to hide it), `viewAs` and `form` (previews only). `MorePanel` is the sheet's body alone, for a preview.

`AppShell` takes the bar as its optional `bar` prop and places it over the page's foot below 744px.
