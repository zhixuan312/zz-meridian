# Settings

The Settings page holds the workspace, how Meridian looks on this device, and what assistants may do, each in a section that saves on its own. It holds only what a record or the device stands behind: the sample sends no notifications, so there is no Notifications section, and a product that does adds the section with the record behind it.

Status: beta

## Structure

The head is "Settings" and one line, "The workspace, how Meridian looks, and what assistants may do."; on a phone the name is in the top bar and no line is drawn. No freshness and no action. Under it, on a form page's own measure (`form-width`), which fills the canvas from its left edge until it is wider than the form needs, one section a card, one gap apart, each a Form section titled inside its card; a setting is a row, its name and one line at the left and its control or its value at the right:

| Section | Saves | Controls |
|---|---|---|
| Workspace | Save bar | Name (required; an invitation to join names the workspace by it), address (a value, not a field: nobody changes it here) |
| Appearance | At once, on this device | Theme (System, Dark, Light), accent (five swatches), density (Comfortable, Compact) |
| Assistant | At once, on this device | Show the assistant (a switch), only where the product has an assistant |
| Agents and MCP | Nothing to save | The locked rule that every proposal waits for approval |

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: "Settings" in the head with a bar in its line's room, then Workspace, Appearance and Agents and MCP, each a still card (`NotYet`) at its place and height at both widths, at the page's own width (`form`). Whether there is an assistant is known only at the request, so its section keeps no room here |
| Assistant not resolved yet | The Assistant section keeps its place as a skeleton; once the request says the assistant is configured it becomes the section, and when it is not the place closes |
| Editing Workspace | The save bar; Save confirms with a toast "Workspace saved" and the bar leaves |
| Save refused | A critical banner "Save needs attention" with the reason above the fields; the edit and the save bar stay, and Discard puts the saved name back |
| Empty name | The field's error; Save does nothing until it is fixed |
| The assistant switched | It applies at once; a toast says "Assistant shown" or "Assistant hidden" |
| Workspace not read | The section says the workspace could not be read and offers no form, so nothing can be written over a name the page could not see |
| Workspace read-only | For someone who may read the workspace and not change it, an Admin in the sample: the field is disabled and the section reads "Read-only" beside a lock, with no save bar, and nothing names who can change it. Someone who may not read it, a Member or a Viewer, sees no Workspace section |

## Data

Appearance reads and writes `usePreferences()` (stored on the device). The workspace's name and address are the one row of the `workspace` collection, read under `workspace:read` and saved through the `save-workspace` action, which asks `workspace:update`; the row is seeded from `app.config.ts`. The record holds no time zone: every date is cut on `app.timezone` in the configuration, set once. The page registers no collection with `useLive` (`src/lib/live.ts`): it is read fresh on each visit, and a change made elsewhere meanwhile shows on the next.

The action accepts only a string name and trims it before saving. A blank or non-string name returns the form's name refusal without writing the row or invalidating its reads; a Server Action caller cannot turn an object, array or number into a workspace name.

## Surfaces

- **Console**: one column of cards, each setting a row.
- **Mobile**: the same, each control under its setting's name but the assistant's switch, which stays at the right of its own; the save bar stands at the foot of its card and stays in view.
- **Embed**: not offered. An agent changes no setting: the person changes it on this page.

## Agents

This is where people see the rule (locked on) that nothing an agent proposes runs without approval, a removal included. The assistant section, shown only where the product has an assistant, holds the person's switch for its panel.

### What the agent reads

Every section's current values, which neither an input's nor a switch's text carries: the workspace's name and address (and an unsaved edit, when there is one), this device's theme, accent and density, whether the assistant is shown, and that every proposed change waits for approval. Each section reports its own line; `SettingsBody` shares them as one context, built by `settingsContext`. None is offered to an agent as a change, and the context says so. It holds no list, so its size is its four sections': within the budget of 2,800 characters every context is held to, 1,885 with every section's line at 400 characters.

- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **MCP App:** no embed view yet; an MCP server can return this context as a tool's text (`docs/agents.md`).

## Accessibility

- Workspace alone has a submit, for someone who may change it; switches carry their label and description.

## Content

- Every switch says what is on, never "Enable…".
