# Surfaces and inventory

A dashboard built on Meridian is read in three places. This guide says what each place is, how every card in the system behaves in each, and which card owns the difference, so a page is designed once and holds in all three.

## The three surfaces

| Surface | Where | Width | What frames it | Navigation |
|---|---|---|---|---|
| **Console** | A browser window, 744px and wider | 744 to 2560px | The rail at the left, a hairline between it and the page: a compact rail of marks to 1123px, the side bar from 1124px | The rail, always visible; the command palette |
| **Mobile** | A phone or a narrow window, under 744px | 360 to 743px | The page fills the screen, over the phone's bar | A floating phone bar with More |
| **Embed** | An MCP App: a `ui://` resource a host (an AI chat client) renders in a sandboxed frame beside a tool result | Whatever the host gives: usually 360 to 760px inline, the whole panel in fullscreen | The host's own surface; Meridian draws no frame, rail or masthead | None. One view per tool; "Open in Meridian" leaves for the console |

The surface is a fact about the container, not the device: a console on a 700px window is the mobile surface, and an embed in fullscreen on a 1440px display is still an embed.

### Two things decide how a page is drawn

Neither follows the other (`src/styles/base.css`).

**The frame follows the window's width.** It has three forms.

| Window | The frame |
|---|---|
| Under 744px | The phone's bar, floating over the page's foot |
| 744 to 1123px | The compact rail, `rail-compact` 76px wide: each place is its mark alone, and a tooltip says its name on hover and on focus. A page under another is always drawn, and a count is a dot at its mark's corner |
| 1124px and wider | The side bar, `rail-width` 260px wide: each place by its mark and its name, the groups named, a branch of sub pages closed until it is opened |

**The grammar follows the pointer.** *Under a pointer* means a mouse or trackpad in a window at least 1024px wide; everything else, a tablet at any width and a narrower window included, is *under a finger*. Sizes, type, hover, the two rows of the head and where the tools stand follow it.

| | Under a pointer | Under a finger |
|---|---|---|
| Search | In the rail, under the product's sign | In the top bar from 744px; a phone's places are in the bar and in More |
| Alerts | At the foot of the rail, beside the person | In the top bar |
| Ask, when there is an assistant | At the top right of the page, on the name's row | In the top bar |
| The page's name | In the head, above its one line | In the top bar under 1024px. From there a page headed by its name draws it in the head, and a page headed by a sentence draws the sentence alone |

### Console

The default. The rail stands on the page's own ground, and each page is a `PageFrame` beside it: the head above the rows, in the page's one scroll region.

The head is two rows under a pointer. The first is the page's name, with the freshness, the page's controls and its main action at its end, and Ask last. The second is one line, the page's whole width: for a page that leads with figures, the sentence that states them; for a list, a form or Settings, what the page answers; for a record, its facts. A page headed by a sentence draws no other line under it. Home draws its line only when a service is not operational (`docs/data-display.md`, "A title that states the figures"). When the page scrolls, a bar with the page's name comes in under Ask, which does not move.

What a part says about itself waits behind its title. A card's description, and what a figure counts, are drawn on a press on the title or the figure's name, and a second press, Escape or leaving the title hides them. Nothing else on a card opens an explanation, and nothing at rest says there is one. A Form section is the exception: its description is an instruction, so it is drawn under its title.

Rows of cards follow the splits: full, halves, thirds, and two thirds beside one. A page names its own width: `data` fills the canvas (an analytical page), `form` is a form page's measure, which fills the canvas until the canvas is wider than a form needs and keeps to its left edge from there, and `reading` is one long document. Settings is the page that takes `form`. Under a pointer a page less than 900px wide inside its gutters, as beside the open assistant, stands on two columns and not three.

A change of place, of period and of the assistant's column moves the page area over 240 ms, while the rail, the phone's bar and a toast stand still. A link or a push of the product's own takes part when it names the type (`transitionTypes={['page']}`); Back and Forward, and every change under reduced motion, are made at once.

### Mobile

Below 744px the rail is not drawn and a floating phone bar stands over the page's foot. Every split stacks to one column, as it does in any window under 1024px. The bar holds up to four pages of the current workspace and More. Marks (`bar: true`) choose the starting places, not a closed pool: the first four marked pages the person may open, in navigation order, take places 1-4, unmarked top-level pages fill the rest in navigation order, and without a mark the first four top-level pages do; a page the person may not open is skipped. Places 1-3 never move; place 4 is the last top-level page opened from More in that workspace, marked or not, kept across visits. A workspace with at least four open pages always shows four plus More; fewer show the ones it has. More opens a sheet with one workspace at a time, its pages, install, account, appearance and Sign out. A page that is not on the bar lights More. Specific changes, owned by the cards named:

| What | Console | Mobile | Owner |
|---|---|---|---|
| Navigation | Rail | Floating glass bar 16px from the sides and bottom: four pages plus More while the workspace has four pages the person may open (fewer show the ones it has). Marks choose the starting places and places 1-3 never move; place 4 is the last top-level page opened from More, marked or not. A child page lights its parent, a hidden page lights More, and a hidden page with a count adds a dot to More. More shows one workspace at a time; a workspace name switches to its first page. The bar follows the address, so a cross-workspace link switches it and Back switches back, and an open More sheet closes on any change of address. The glass lens is a press-and-drag selection, jumps under Reduce Motion, and the bar is opaque under Reduce Transparency | Phone bar |
| Head | Under a pointer two rows: the name with the freshness, the controls and the one primary action, then one line | The top bar names the page and, under it, the workspace and the freshness ("Business · Updated 4 min ago"). The head holds the sentence, wrapped, then the page's controls; a page headed by its name draws no line, except a record, whose facts stay. The primary action ends the head of the list it adds to, and floats above the bar's right end with its label only on a page with no such list. A detail page gets its own back link | PageFrame |
| Metric tiles | One card split by hairlines, as many across as the row holds, counted from the row's own width and never leaving a hole: four stay two until 62rem, then four; three stay two until 48rem, the last spanning the row, then three; five or more run two, then three from 48rem, the odd last spanning the row | The rows of one card in a window under 768px: the name and its line at the left, the figure at the right | Row `tiles` |
| A wall of compact tiles | The cells of one card, a hairline between them: three across under a pointer, so six are two rows; each tile has its change at the right of the name's row. The card that holds the wall says what the change is against | Two to a row; each tile is three rows: the name, the change, the line | Metric tile, which reads its own width (14rem); the page lays out the wall |
| Tables | Columns, sortable heads | A list of cards, one per row: the primary column as the title, two or three facts under it, the status at the end; low-value columns drop first (`hideBelow`). Both read the table's own width, so a table in a narrow frame on a wide screen becomes cards too | DataTable |
| Dialogs | Centred, 520px | A bottom sheet, full width, safe-area padding | Dialog |
| Menus and selects | Popover | Popover, at least 44px rows on touch | Menu, Select |
| Charts | Full height, a date label every 92px at the closest | The height the page gives it, 3 to 4 date labels; the Meridian follows the finger and the tooltip pins to the top edge | TrendChart |
| Toolbar | Search, filters and view controls in the table's title row | Search and one icon-only Filters button share one row, wrapping to two lines under 20rem of the bar's width; the filters open in a sheet | FilterBar |
| Touch targets | Under a pointer a 32px default control; under a finger, on any width, as on a phone | Every control at least 44px tall where it is the main interaction (`control-lg`); safe areas from `--safe-top/right/bottom/left` keep content clear of the notch and home bar, and the bar covers no button or focused field | Button, Field, PageFrame |

### Embed (MCP Apps)

An MCP App is a tool's own interface: the host calls a tool, the tool's result names a `ui://` resource, and the host renders that HTML in a sandboxed iframe in the conversation. The host tells the app its theme, its display mode (`inline`, `fullscreen` or `pip`), its container size (often a `maxHeight` in inline), its safe-area insets, its platform, and a set of standard style variables (`--color-background-primary`, `--color-text-primary`, `--font-sans`, `--border-radius-md` and so on). The app reports its own height (`ui/notifications/size-changed`), may ask to change display mode, call tools, and open links; the host has the last word on all of it. (Specification: modelcontextprotocol/ext-apps, 2026-01-26.)

Meridian's rules for the embed surface:

1. **Look like a guest.** The background is transparent; the host's ground shows through. Text and lines take the host's colours through the token bridge below; the accent stays the product's, because it is how a reader recognises whose card this is. Type follows the host's `--font-sans` when given.
2. **One view, one job.** An embed answers the question the tool was called for: one metric with its trend, one chart, one short list, one record. It never has a rail, a masthead or a page of rows.
3. **Fit inline.** Inline views fit the host's `maxHeight` (design for 480px): at most one figure row and one chart, or a short list (the sample's hold four). Anything longer offers **Expand**, which asks for `fullscreen`; if the host refuses, it opens the console in a new tab (`ui/open-link`).
4. **Fullscreen is the console without the shell.** The same `Stack` and `Row`s as the page, under an `EmbedFrame` head (title, freshness, Open in Meridian), and no rail. An embed never carries the Tile: Home's opens on the revenue card where the console opens on the Tile.
5. **Report height, never scroll inline.** The view measures its body and sends `size-changed`; an inline embed has no scrollbar of its own.
6. **Respect the safe area.** Padding adds `safeAreaInsets` on mobile hosts.
7. **Say when the host refuses.** A refused context is tried once more only while it is still the current shared view on the same live bridge; a newer share or an unmounted embed makes the old retry obsolete. Ask then carries the current view's address if both attempts fail; a refused question is told to the person with its words, so nothing pressed is silently lost.
8. **Act through the host.** A button in an embed calls a tool or sends a message; it never navigates the frame. A destructive action is never a bare button: it is a Proposal marked critical, and it runs only when the person approves.

The host owns an embed's theme from the first context message onward: device preferences and later storage events
cannot overwrite it. When the host specifies no theme, Meridian leaves it unset so CSS follows the system scheme,
including later system changes. The generated token bridge follows that scheme too: its fallback neutrals match the current theme, its planes stay transparent, and supplied host variables still win.

The token bridge, applied by `EmbedSurface` on every embed route (`app/embed/layout.tsx`, `data-surface="embed"`), maps the host's variables onto Meridian's roles and falls back to Meridian's own value when the host sends nothing:

| Meridian role | Host variable |
|---|---|
| `ground` | transparent |
| `surface` | `--color-background-primary` |
| `surface-raised` | `--color-background-primary` |
| `surface-sunk` | `--color-background-secondary` |
| `ink` | `--color-text-primary` |
| `ink-2` | `--color-text-secondary` |
| `ink-3` | `--color-text-tertiary` |
| `line` | `--color-border-primary` |
| `line-strong` | `--color-border-secondary` |
| `font-sans` | `--font-sans` |
| `radius-control` | `--border-radius-md` |
| `radius-card` | `--border-radius-lg` |

What does not bridge: the accent, the status colours and the chart slots (they carry meaning, and the host has no equivalent), and how a figure is set (tabular digits, its unit at its own size, so a number reads the same in the console and in a chat).

## Two operators: people and agents

A dashboard used to have one operator: a person pointing, tapping and typing. A Meridian dashboard has two. The second is an agent, an AI assistant that reads the dashboard and acts on it through tools. It works in two places: from a chat where the dashboard appears as an MCP App, and in the console's own assistant panel (`docs/assistant.md`). The agent does not get a different interface. It gets the same views, with five rules that make them safe and useful to share:

| Rule | What it means | Where it lives |
|---|---|---|
| **Addressable** | Every view's state is in its address: the period, filters, the selected record, the sort, the page. An agent opens exactly the view it means by calling a tool with those arguments; a person shares a link that opens the same view. | Query parameters on console routes; the same names as tool arguments on embed routes |
| **Legible** | Every embed view tells the model what is on screen, as labelled lines and as structured facts, and tells it again when that changes (a filter, the period, the day the Meridian points at). "Why did this spike?" then has a referent. | `useShareView` (`ui/update-model-context`) |
| **Consent** | An agent may read anything the person may read. It changes nothing without a person: every write it wants arrives as a Proposal (what changes, before and after, why, what else it touches) with Approve and Dismiss. A removal is proposed like any other change, marked critical, and runs only when approved. | Proposal |
| **Provenance** | Whatever an agent did stays marked: an activity line names the agent and the person it acted for ("Claude raised the rate limit · for Jonas Weber"); a filter or a view an agent set says so until a person changes it. | Agent mark, Activity feed, Filter bar |
| **Handoff** | A person can hand a card to the agent in one press: a question about exactly what the card shows goes into the conversation. In a host the card carries Ask; on the console the page has one Ask, and its panel opens on the questions the cards leave. Either appears only where an agent is listening, so the console never shows a dead control. | Ask about |

These rules cost the console almost nothing (addressable state is good practice anyway; provenance helps every team), so a page built once serves both operators on every surface.

### What an agent sees and does, per surface

| | Console | Mobile | Embed inline | Embed fullscreen |
|---|---|---|---|---|
| Reads | The assistant panel reads the view's shared context, the page and the product's data; Activity shows its audit | Same | The view's shared context | The view's shared context, the same one |
| Asks (person to agent) | Ask at the page's top right (in the top bar under a finger) opens the assistant panel, a column beside the page from 1024px, on the questions the page's cards leave | Ask in the top bar opens the panel as a sheet, on the same questions | Ask on cards | Ask on cards |
| Proposes (agent to person) | A Proposal in the assistant's thread | Same | One Proposal card per tool result | Same as inline |
| Marks | Agent mark and "via" | Same | Same | Same |

## Inventory

What exists, by layer, and how it changes per surface. "Same" means the card needs no surface rule of its own because the layer beneath it adapts.

### Layer 1 · Base

| Card | Job | Mobile | Embed |
|---|---|---|---|
| Planes | The ground, which the rail shares, and the surfaces that step away from it: paper and hairlines, not shadows | Same, with no rail | The ground and the rail's `frame` transparent |
| Text roles | Display, page, section and card titles; figure; lead, body, small, caption, eyebrow; and mono, for identifiers and code, which is the same face with tabular figures: there is no monospace face | Under a pointer a page's name is 28px; under a finger from 1024px it is sized by clamp, and on a phone the top bar carries it | Same; host font when given |
| Shell | AppShell, PageFrame, Stack, Row, the three page widths | Phone bar replaces the rail below 744px; rows stack below 1024px | Replaced by EmbedFrame |
| Icons | Lucide at 1.75 stroke: 14, 16 and 18px | Same | Same |
| Motion | Arrive, answer, float, and the page area moving when the place, the period or the assistant changes; reduced motion collapses all | Same | Arrive only on first render, so a re-render in the thread never replays |
| App mark | The product mark at 20, 24, 28 and 32px | Same | 20px in the embed head |
| Lockup | The product's sign: the mark and the name, with the workspace in view under it, at the top of the side bar; the mark alone in the compact rail | Not used | Not used |
| Wordmark | The product's name drawn in the default brand's letters, for a name that stands as a sign: in the Lockup, on sign in and not found | On the standalone pages | Not used |
| Surface | Where a view is being read, the console or an MCP host, and what it may ask of that host: the bridge, the host's theme and style variables, and the one shared context both agents are told | The console, with no host: `expand` opens the console page | Started by `EmbedSurface` in `app/embed/layout.tsx`, on every route under `app/embed/` |

### Layer 2 · Components

| Group | Cards |
|---|---|
| Actions | Button, Icon button, Menu |
| Input | Field, Input, Textarea, Select, Combobox, Checkbox, Radio group, Switch, Segmented, Search input |
| Display | Card, Badge, Status dot, Delta, Avatar, Agent mark, Tooltip, Progress, Key value, Copy field, Kbd, Popover, Disclosure |
| Navigation | Tabs, Breadcrumb, Pagination |
| Feedback | Banner, Toast, Dialog, Sheet, Empty state, Skeleton, Spinner |
| Data | Table |

All components are surface-agnostic by construction: they size from control tokens and take their colours from roles, so the console, the phone and the host all restyle them through tokens alone. The three with a surface rule are Dialog (bottom sheet under 640px), Table (card list, through DataTable) and Tabs (scroll-snap strip on phones, never wrapping to a second line).

### Layer 3 · Patterns

| Pattern | Job | Console | Mobile | Embed |
|---|---|---|---|---|
| Rail | Navigation, workspace, account; under a pointer Search and the alerts | A column of marks 76px wide from 744 to 1123px, the side bar from 1124px | Not shown; the phone bar takes its place | None |
| Phone bar | Navigation, workspace, More: pages, install, account with View as, appearance, Sign out | Not shown; the rail takes its place | A floating glass capsule 16px from the sides and bottom: four page places and More while the workspace has four pages the person may open (fewer otherwise), places 1-3 fixed and place 4 the last top-level page opened from More, marked or not; marks choose the starting places. Child pages light their parent, hidden pages light More, a hidden page with a count dots More; the lens is a press-and-drag selection; Reduce Motion jumps and Reduce Transparency makes it opaque | None |
| Shell tools | Search and commands (⌘K) and alerts, one press away while the page scrolls | Under a pointer in the rail: Search under the sign, the alerts at the foot; under a finger in the top bar | The alerts in the top bar, opening as a dialog: a sheet from the foot under 640px, centred from there; no Search | None |
| Assistant | The panel beside the page where a person asks about what they are looking at, opened by Ask | A column at `assistant-width` 400px from 1024px, a sheet over the page under it | The panel as a sheet | None: the host has its own conversation, and Ask posts into it |
| Command palette | Every destination and global action behind ⌘K | Centred, 600px | Centred, the screen's width less 24px | None |
| Appearance menu | Theme, accent, density | Not in the rail: Settings sets the three, and the command palette the theme | In More's foot | None: the host decides the theme |
| Period select | The reporting period, in the URL or held by the page | At the end of the name's row | Under the head's sentence | None: the period is the tool's argument, named in the embed's title |
| Freshness | When the data last arrived; stale after a contract | On the name's row, before the controls; offline and update-ready states replace it in place | The top line beside the workspace name ("Business · Updated 4 min ago"), or "Offline · showing 09:00" / "Update ready" | Embed head |
| Tile | What the product's overview opens on: one conclusion on the brand's pigment, with the scale it comes from. A product has one | Home's first row; the scale beside the words where the Tile is 48rem wide | The scale under the words | Never: an agent's surface opens on the revenue card |
| Featured metric | The page's one leading figure with its chart, first after the head on Revenue, Usage, Now and Services, with up to three supporting figures in its foot; or two figures of equal standing as the halves of the one card | The whole first row; two figures side by side, from 42rem of the card's own width | Full width; two figures in one column, the first figure first; the foot's figures one under another | Inline and fullscreen; Home leads with it, the inline view with three tiles under it |
| Metric tile | One number, its change, its shape, and one finding beside a neutral dot (a fact) or the warning dot (it needs a look). Compact, one of a wall of many: the name, the change, one line and the shape | Up to four across in one card; a wall of compact tiles three across | The rows of one card; compact tiles two to a row | One to three across; the inline view's figure row |
| Figure rows | A named group of figures as the rows of one card: a name, a figure, one line | One column of a row, such as Home's two groups | The same rows | The same rows |
| Sentence rows | Facts from the records, one sentence a row, with the kind of fact at its start or a link in it | One line a row, or two in a narrow column | The sentence wraps | The same rows |
| Head status | The head's one line when something is not normal: a warning dot, one sentence, and the way to where it is handled | Under the page's name | The same, in the head | Not used |
| Meridian | One time cursor for every chart on a page, and for every tile and Sparkline with one value for each of its dates | Pointer and arrow keys | Finger: press and drag | Same, inside the view |
| Trend chart | A time series on one axis; or parts of one whole, stacked | 248px tall, or `fill`, its card's height (220px at least) | The height the page gives it | Inside the Featured metric: 132px inline, `fill` in fullscreen |
| Column chart | Counts side by side, one column a category or a period; or each column a whole split into its parts | 200px tall, or its card's height; a value above each column while a column is 36px or wider | Date labels thin and category labels cut shorter; under 36px a column, a value shows for the column pointed at, and a stacked chart's readout pins to the leading edge | Same as mobile inline; the console's in fullscreen |
| Sparkline | Shape beside a figure; it marks the pointed day only when its values are the page's | Same | Same | Same |
| Bar list | A ranked list with bars | Same | Same | Fullscreen only: Now's compute in use, as the page draws it |
| Diverging bars | Signed rows either side of one zero line: a net change by category, one customer against the company | Same | Long labels are cut sooner, and a level that would touch its neighbour hides its words | Same; no embed view draws it yet |
| Composition bar | One whole split into parts | Legend on one line that wraps, or with `rows` a row a part | Same | Same; no embed view draws it yet |
| Heatmap | Weekday by hour, or a year of days | 24 columns of hours; a calendar's column is a week | Hours grouped in threes (8 columns); a calendar shows the latest weeks that fit at 12px a cell | Fullscreen only |
| Uptime bars | A service's state, a bar a day | Every day it is given | Every day it is given, the gaps tighter | Same as mobile |
| Range strip | Each row's own range from one value to the other, both ends marked, against one or two reference levels | A third of the width for the label, the rest for the plot; both values as text at the right of each row | The same; long labels are cut sooner and the figures stay at the right | Same as mobile inline; the console's in fullscreen |
| Interval timeline | What ran and when on one time axis: a row a series of runs from start to end, a now line when the window holds it | Every row; the axis at every level | Three axis ticks under 640px; a run too short to draw is a marker at its start | Same as mobile inline; the console's in fullscreen |
| XY line chart | A measure over a numeric x-axis: a distribution as a step line, a reading against a reference as a straight one | 240px tall; one y-scale for every series | The same; the three x ticks stay labelled at every width | Same as mobile inline; the console's in fullscreen |
| Filter bar | Search, filters and view controls for one list | One row | Search and one icon-only Filters button on one row, wrapping to two lines under 20rem of the bar's width; the filters open in a sheet | Fullscreen only: the whole bar, with who set the filters |
| Data table | A list of records: sort, select, page, empty and loading states | Columns | Card list | Four rows, Expand |
| Page loading | What a route shows while its page streams in: the head as tall as the page's, and a still card in each part's place, at the part's own height | The page's own width | Same, at the phone's heights | None |
| Activity feed | What happened, who did it, when | Timeline | Same | Fullscreen only: Now's six newest events, as the page draws them |
| Status list | Services and their state; with `run`, how long each has been operational and whether that is its longest | Rows with uptime bars; a run on a line under the bars | Rows, bars under, a run under them | Same as mobile |
| Incident card | An incident: what is affected, its state, its owner and its ticket, and every update timed from the incident's start | On Now the open incident with its newest three updates; on Services one card with every open incident and all its updates, then a row for each resolved one | The full width under the services; the owner and the ticket wrap | Fullscreen only; an inline view reduces a live incident to a Banner |
| Detail head | A record's identity, state and actions | The name and state with the actions on their row, the record's facts under them | Its own back link, the name and state in the top bar, the facts and the secondary actions in the head, the primary floating above the bar | Embed head |
| Form section | A titled group of settings with its own save | One card: the title with its description under it, then the fields; a setting's name at the left, its control at the right | The same card; a control that does not fit wraps under its name | Not offered |
| Embed frame | The head and token bridge of an MCP App view | Not used | Not used | Always |
| Ask about | Hands a card to the agent as a question | Each page's protagonist (the Tile, its Featured metric, its list or its record's card) leaves its question for the panel, when the assistant is on; the card draws no button | Same, the panel as a sheet | A button on cards, when a host is connected |
| Proposal | An agent's write, waiting for a person's Approve | In the assistant's thread | Same | The tool result's card |
| Prose | Markdown a person or a model wrote, rendered safely | Reading width, `base` | One column; tables wrap | `sm`, host font |
| Export button | The rows behind a view as a CSV, with the filters already applied, so the file matches the screen | On Requests only, at the end of the list's filters; the browser reports the download when it has an `href` | In the sheet the Filters button opens | None: the console's export is the page's |

### Layer 4 · Pages

| Page | Preset | Console | Mobile | Embed view |
|---|---|---|---|---|
| Home | The product's overview: the company's six parts | The Tile, revenue, full · the company 1/3 + running it 1/3 + worth knowing 1/3 · the year in columns, full · A year, counted, full | One column, the Tile first, its scale under its words | `home` inline: the revenue card and three tiles; fullscreen: the page's parts, opening on the revenue card |
| Requests | List: three tiles, a table with its filters and Export, detail on select | Tiles over the table | The tiles as rows of one card, then a card list | `requests` inline: the four latest that match the tool's query; fullscreen: the table with its filters |
| Request | Detail: head, facts, trace, payloads | Request, its facts, full · Trace, full · Request body 1/3 + Response body 2/3 | One column | Not offered; the inline list links here |
| Revenue | The Business home: what customers paid, by plan, by model and by customer | Revenue featured metric with trend and three figures in its foot, full · who pays 1/3 + what they buy 2/3 · revenue a period by plan, full · every customer, the last 14 days, a wall of six, full · worth a look, full | One column, the revenue card first with its three figures one under another, the wall two across | Not offered |
| Usage | Requests over a period, the period counted, then the last 30 days by when, where, what and how | Requests featured metric with trend, full · a year of requests, a day a cell, full · The period, counted, full · When they come, full · Where from 1/3 + What is asked for 2/3 · How it was answered, full | One column, the requests card first; the calendar's latest weeks; the hours grouped | Not offered |
| Now | The Engineering home: how steady it has been, what is up and open, what ships and what changed | Days inside the band featured metric with trend, full · services, now 2/3 + open incident 1/3 · models, now 2/3 + compute in use 1/3 · work 2/3 + shipping 1/3 · slowest endpoints 2/3 + changes 1/3 | One column, the days inside the band first, then the services, each table a list | `now` inline: the incident banner and the status list, four services at most; fullscreen: the page's nine parts |
| Services | Uptime over 90 days, each service over 90 days and every incident | Uptime featured metric with trend, full · each service, 90 days, full · incidents, full (the open ones first, then the resolved as rows) | One column, the uptime card first, then the services | Not offered; the embed of the present is Now's |
| Customers | List with sparklines | Three tiles · table | The tiles as rows of one card, then a card list | Not offered |
| Customer | Detail: head, three figures, where it stands, what it asks for, its latest requests | Three figures · where it stands, full · what it asks for 1/3 + its latest requests 2/3 | One column | Not offered |
| API keys | List with destructive actions; Create key in the head | Table | Card list, Create key in the list's own head | Not offered |
| Members | List with destructive actions, then the roles; Invite member in the head | Table · Roles & access, a matrix | Card list, Invite member in the list's own head; the matrix scrolls inside its card | Not offered |
| Tickets | List: summary tiles, a table with its filters, a create dialog and a row menu to move a ticket | Tiles over the table; New ticket in the head | The tiles as rows of one card, then a card list with New ticket in its own head | Not offered |
| Tests | List: summary tiles, a table with its filters; read-only | Tiles over the table; a run links to its release and its requests | The tiles as rows of one card, then a card list | Not offered |
| Releases | List: summary tiles, a table with its filters; read-only | Tiles over the table; a release links to its runs | The tiles as rows of one card, then a card list | Not offered |
| Settings | Reader: form sections | `form` width, from the canvas's left edge | One column | Not offered |
| Sign in, Not found | Standalone: one sentence at poster size | Centred on their own width; on sign in the panel stands beside the sentence from 1024px | One column | Not offered |
| Error | A view that did not load, inside the shell | One card with Retry and a second way out | Same | Not offered |
| Agent proposal | Showcase: a Proposal end to end | The embed view itself | One column | `proposal`: one Proposal card with its states and Approve (no Expand — the card is the whole view) |
| Records | Template: optional summary tiles over a data table with its filter bar. Members, Customers, Requests, API keys, Tickets, Tests and Releases are arranged by it | Tiles in one row over the table | The tiles as rows of one card, table as a card list | Not offered |

### Layer 5 · Product workspaces

Not a component: a product's own grouping of its pages. The sample declares three workspaces, Main, Business and Engineering, in `src/app.config.ts`, and each of its fifteen destinations belongs to one. The address decides which workspace a page is in, and a workspace decides only which destinations the rail and the command palette list; access stays with each page. `docs/product-workspaces.md` is its guide: the workspaces and what each is for, where each destination lives, how a page finds its workspace, who can do what, tasks to try, how a product makes its own, and what the sample does not do.

| Surface | What a workspace changes |
|---|---|
| Console | The rail and the command palette list the destinations of the workspace in view; the rail's menu switches between workspaces |
| Mobile | The phone bar lists the workspace's places and More lists its pages; a workspace name switches to its first permitted page, and a workspace with no permitted page is not offered |
| Embed | Nothing: an embed view has no rail |

## Adding to the inventory

A new card passes two questions first: **useful** (a page needs it now, named) and **unique** (nothing here does the job; look one layer down first). It then states its behaviour on all three surfaces, or says "same" and why.
