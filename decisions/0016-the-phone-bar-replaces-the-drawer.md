# 0016 · The phone bar replaces the drawer

Date: 2026-12-17 · Status: accepted

## Context

Below 1024px the console opened navigation through a drawer behind a menu button in the top bar. Reaching a page took a
press in the top-left corner — the hardest place for a thumb to reach — and then a press in the drawer. The drawer also
named every workspace and every page at once, so it could not scale to a workspace with twenty or thirty pages, and it
repeated the rail's tree on a surface that has no room for it.

The phone design puts navigation at the bottom, under the thumb: a floating glass bar with up to five places, the last
one More. The glass lens is plain CSS over the page, the selection follows a press immediately and can be dragged, and
Reduce Motion and Reduce Transparency are honoured without WebGL.

## Decision

- **Below 1024px the console draws a phone bar; the drawer and `NavTrigger` are removed.** The rail remains at 1024px
  and wider. A product passes its bar through `AppShell`'s new `bar` prop. *Why:* the bar is a thumb-reachable,
  always-present navigation and the drawer's modal frame no longer has a job.
- **The bar has at most five places: three fixed, a fourth and More.** Marks (`bar: true`) choose the starting places,
  not a closed pool: the first four marked pages the person may open, in navigation order, take places 1-4; with fewer
  marks, the unmarked top-level pages fill the rest in navigation order, and with no mark the first four top-level pages
  do. A page the person may not open is skipped, so it is never a hole. The first three never move; the fourth is the
  last top-level page opened from More in that workspace, marked or not, kept in the browser across visits and per
  workspace, until they open another one from More. A child page lights its parent place, a page the bar does not hold
  lights More, and More carries a dot when a hidden page has a count. The bar never grows a sixth place and never
  scrolls; while the workspace has at least four pages the person may open, it shows four pages plus More, and a
  workspace with fewer shows the ones it has. *Why:* fixed positions become muscle memory, More is always the last
  place, and a growing bar would move every place a person learned.
- **More holds one workspace at a time.** With more than one workspace a row of names sits at the top for switching;
  below it are the pages of the workspace in view, then install, account with View as, appearance and Sign out. A
  workspace with no page the person may open is not offered. A workspace name opens its first permitted page. *Why:* a
  flat list of every page in every workspace was the drawer's scaling problem, and switching needs one press for the
  name and one for the page.
- **The bar follows the address.** A cross-workspace link from a card or search switches the bar with the page, and Back
  switches it back; nothing about the workspace is stored. *Why:* a pasted link, a refresh and Back must all agree with
  the page in view.
- **The primary button floats above the bar's right end.** The page's main button moves from `actions` to `primary` and
  renders once, keeping its label; secondary actions stay in the masthead. *Why:* the floating button is where the thumb
  already is, and a duplicate button in the DOM would double the accessible control.
- **The page opens on its data.** On a phone the name and freshness move into the top line, the summary folds to one
  line, metric tiles run two per row with an odd last spanning the row, search and Filters share one row, and a detail
  page carries its own back link. Safe areas keep content, controls and focused fields clear of the notch, home bar,
  bar and floating primary. *Why:* a phone first shows the figures, not three lines of masthead.
- **Glass is CSS only.** Dark and light themes each own their glass tokens (face, edge, blur, cast, lens); labels keep at
  least 5:1 contrast over the darkest content. Reduce Motion makes the lens jump; Reduce Transparency makes the bar
  opaque. *Why:* WebGL reads no screen content and would duplicate the page a second time; CSS keeps weight, contrast
  and the two accessibility settings.

**Rejected.** Keeping the drawer beside the bar: two navigations for one address, and two things to keep in step.
Making the bar scroll horizontally with every page: places stop being fixed. A sixth place for More or an overflow
menu: More is the overflow. A WebGL or liquid-glass library: the bar needs a surface, not a refraction of the page.

## Consequences

- `AppShell` no longer draws a drawer or a navigation trigger; adopters pass `bar`. `NavTrigger` and the console's
  drawer hooks are gone (the Atlas keeps `useNavDrawer` for its contents drawer). `CHANGELOG.md` names the breaking
  change and the `actions` → `primary` move.
- The phone navigation scripts press the bar's places and More instead of a drawer trigger.
- The bar adds a fixed element over the page's foot; pages reserve bottom space so their last control stays above the bar
  and the floating primary.
- Cached page visits (`staleTimes`) and offline states are delivered by the data-layer work alongside this change, not by
  the bar pattern itself.
