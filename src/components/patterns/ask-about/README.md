# Ask about

Ask about hands a card to the agent: one press posts a question about exactly what the card shows into the conversation, as the person.

Status: beta

## Anatomy

1. **Button** (in an MCP host): 28px, a sparkles icon and the word Ask, `accent-ink` on transparent, `radius-md`.
2. **Tooltip**: "Ask the assistant about this".
3. **Question left for the panel** (on the console): nothing is drawn. The part leaves its question in the page (`data-ask`, hidden), and the assistant's panel lists it among the questions it opens on. The console has one thing that reads "Ask", at the page's top, on every page.

## Composition

Placed in a card's header actions, a Filter bar's `ask`, or the first FormSection's actions on a settings page. It reads `useSurface().ask`; when that is absent it renders nothing.

## Data

`question` is the text posted, written for a person to read in the thread, naming the card's facts: "Why did requests fall on 27 September?" When the Meridian points at a day, the question names that day. The panel lists up to five questions, the cards' first, in the page's order.

## States

| State | What changes |
|---|---|
| Rest | `accent-ink` text and icon |
| Hover | `accent-tint` behind |
| Pressed | `press` |
| Focus | 2px `accent` outline |
| Console with the assistant on | No control; after hydration the question is in the page for the panel to list |
| Console without an assistant, or no agent connected | Nothing at all: no dead control |

## Behaviour

- In a host, one press sends `ui/message` with the question as the person's message; the host's agent answers in the thread.
- On the console the person opens the panel and presses the question there; it is sent as theirs, with the page's view context.
- It never sends silently: the question appears in the conversation, in the person's name.

## Surfaces

- **Console** and **Mobile**: no control on the card. The question is in the assistant's panel when the product has an assistant and the person has not switched it off (`ConsoleSurface`, in the shell).
- **Embed**: the button, on cards, whenever a host is connected.

## Agents

This is the person-to-agent handoff. The view has already shared its context (`useShareView`), so the agent can answer about "this" without asking what this is.

## Accessibility

- The button is named by its question ("Ask: Why did requests fall on 27 September?"). On the console the hidden question is out of the accessibility tree; the panel's list is where it is read.
- Contrast (dark, meridian): `accent-ink` on surface 9.60:1.

## Content

- The question is concrete and short; it names the figure, the day or the endpoint.

## Do and do not

- Do put it only on cards whose content a person might reasonably question.
- Do not use it to send commands; a write goes through a tool and comes back as a Proposal.

## Implementation

```tsx
import { AskAbout } from '@/components/patterns/ask-about';

<CardHeader title="Requests per day" actions={<AskAbout question="What drove the trend in requests this period?" />} />
```

In a list's toolbar, pass it to `FilterBar`'s `ask`. A settings page is built of Form sections and has no card head, so its question goes in the first section's `actions`:

```tsx
<FormSection title="Workspace" description="What this workspace is called." actions={<AskAbout question="What do these settings change for this workspace?" />}>
```

Props: `question`, `className`.
