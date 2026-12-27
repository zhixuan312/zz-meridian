# Proposal

A proposal is a change an agent wants to make, waiting for a person: what changes (before and after), why, and what else it touches, with Approve and Dismiss. A removal is proposed with the critical tone.

Status: beta

## Anatomy

1. **Edge**: the card's `line` hairline, in every state but one: a proposal that failed has a `critical` border at 45%.
2. **Head**: the Agent mark at 32px, "<agent> proposes" (`t-caption`) and the title (`t-card`), what will happen as a sentence; the state tag on the right.
3. **Reason** (optional): one or two sentences with the evidence the agent used (`t-small`, `ink-2`).
4. **Changes**: a bordered list of rows: the setting (`ink-3`), the old value in `ink-3`, an arrow, the new value (`ink`, 500).
5. **Impact**: who or what else it touches (`t-caption`).
6. **Note**: why a closed proposal closed, such as its expiry reason (`t-small`, `ink-2`).
7. **Footer**: Dismiss (ghost) and Approve (primary; it reads "Approve and remove" in the critical tone), on `surface-sunk`.

## Composition

Agent mark, Button, on a card (`radius-lg`). The tag "Needs you" is the sign that it waits for a person. The changes list is a Key value pattern drawn as before → after.

## Data

`title`, `tone` (`neutral` or `critical`), `reason` (optional), `changes: { label, from, to }[]`, `impact`, `note`, `onApprove` (may return a promise) and `onDismiss`. Without `state`, `onApprove` is required and the card keeps its own state; a synchronous callback is supported too. With an explicit controlled `state`, the handler is optional: the caller owns the result and may render a settled proposal without an action.

## States

| State | Tag | Border | Footer |
|---|---|---|---|
| Pending | "Needs you", `accent-ink` | `line` | Dismiss, Approve |
| Applying | "Applying…" | `line` | uncontrolled: both disabled, Approve busy; controlled: none |
| Applied | ✓ "Applied", `positive-ink` | `line`; title `ink-2` | none |
| Dismissed | ✕ "Dismissed", `ink-3` | `line`; title `ink-2` | none |
| Expired | ✕ "Expired", `ink-3` | `line`; title `ink-2` | none; the note says why |
| Failed | ✕ "Not applied", `critical-ink` | `critical` at 45% | uncontrolled: the error on its own line, then Dismiss and Try again; controlled: the same when the caller passes `onApprove` to run it again, none otherwise |

## Behaviour

- Approve runs the change once; while it runs, nothing can be pressed again.
- A failure changes nothing and says so; Try again runs it again.
- Applied follows a successful handler return, never the absence of a handler. An untyped uncontrolled consumer that omits `onApprove` follows the existing failure state instead of claiming a change was made.
- A removal is proposed with the critical tone: the button reads "Approve and remove". It is the primary button still: an act that cannot be taken back is asked in the pigment, never in red.
- Controlled, a pending proposal shows buttons, and a failed one does when the caller can run it again; the caller answers the rest.

## Surfaces

- **Console** and **Mobile**: in the assistant panel, under the turn that proposed it; in a card under 30rem (420px) of its own width, a panel's or a phone's, the change rows put the label above the values. Under a finger the two buttons are 44px high.
- **Embed**: the card a tool returns when an agent wants to write.

## Agents

This is the consent rule made visible: an agent may read anything, and changes nothing without a person. Applied proposals become Activity lines with the agent and the person named.

## Accessibility

- An `article` named "Proposal from <agent>: …"; the failure message is `role="alert"`.
- The old value is read before the new one; the arrow is decorative.
- Contrast (dark): reason `ink-2` 7.9:1, old value `ink-3` 6.3:1.

## Content

- The title is the change, in the imperative: "Raise the rate limit for Parallax AI".
- The reason gives the evidence with numbers, not a feeling: "hit its limit 1,284 times in the last hour".

## Do and do not

- Do show every value that changes, before and after.
- Do not auto-approve, and do not hide Dismiss.

## Implementation

```tsx
import { Proposal } from '@/components/patterns/proposal';

<Proposal
  title="Raise the rate limit for Parallax AI"
  reason="Parallax AI hit its limit 1,284 times in the last hour…"
  changes={[{ label: 'Rate limit', from: '1,200 rpm', to: '2,000 rpm' }]}
  impact="Applies to all 14 API keys of Parallax AI."
  onApprove={() => callTool('set_rate_limit', { customer: 'parallax', rpm: 2000 })}
/>
```

Props: `agent` ("Claude" unless told), `title`, `tone`, `reason`, `changes`, `impact`, `note`, `onApprove`, `onDismiss`, `state`, `className`.
