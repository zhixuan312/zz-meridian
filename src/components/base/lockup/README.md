# Lockup

The lockup is the product's sign where it has room for its name: the mark, then the name drawn in the default brand's alphabet. It is the first thing in the side bar. In a project that wears a brand's look (`scripts/brand.ts --look`) the name is set in the brand's face, never in that alphabet, and a product that is the brand itself shows the brand's own wordmark in place of the mark and the name.

Status: beta

## Anatomy

1. **Mark**: the App mark at 32px, or 28px (`size`) in a narrow head.
2. **Name**: `app.name` drawn in the alphabet (`Wordmark`), in ink, with no light: the mark carries the one light. Its frame is 0.6 of the mark's height, so its pen is as thick as the mark's, and it starts 0.3 of the mark's height after the mark.
3. **Line** (optional): one line under the name, such as the workspace in view, in the eyebrow role.

## Rules

- **Alone, the name is centred on the mark.**
- **With a line, both stand inside the mark's height**: the top of the letters is on the mark's top edge and the line's baseline is on its bottom edge. Nothing of the sign is taller than its mark.
- **A name the alphabet cannot draw** (two words, a digit, more than ten letters), and every name in a brand's look, is set in the brand's face at `weight-title`, in the same place, with its descenders whole.
- **The brand's wordmark** (`app.logo` where it is at least one and a half times as wide as high) stands alone, in the version made for its ground (`app.logoDark` on a dark one), and only where the product's name is the brand's. Any other product shows `app.icon` beside its own name.
- **A long line is cut** with an ellipsis, and its `title` holds the whole of it.
- The lockup draws no box and no ground; it stands on whatever holds it.

## Where the drawing comes from

The mark is the file `app.logo` names (`public/logo.svg` in a new project); the letters are `src/components/base/wordmark/alphabet.json`. Both are the ZZ family's drawings: the mark is the family's small form of Meridian's mark, and the alphabet is the family's alphabet. The proportions (0.6 and 0.3 of the mark) are the family's lockup.

## Surfaces

- **Console**: the first row of the side bar, with the workspace as its line. The row opens the workspace menu.
  In the compact rail, 76px wide, it draws its mark alone; for a brand with a wordmark that is `app.icon`.
- **Mobile**, **Embed**: not used.

## Agents

Not applicable.

## Accessibility

- The name is said once: the drawn letters are hidden from assistive technology and the name follows them as text for a screen reader.
- The mark is decorative beside the name.
- The lockup is not a control. Where it opens a menu, the button around it carries the name of what it opens.

## Do and do not

- Do pass the workspace, or whatever one line names what is in view, as `line`.
- Do not set the name in a face beside the mark when the alphabet can draw it (in Meridian's own look), and do not light a letter.
- Do not put a second line, a badge or a count inside the lockup.

## Implementation

```tsx
import { Lockup } from '@/components/base/lockup';

<Lockup />                       {/* the mark and the name */}
<Lockup line="Engineering" />    {/* with the workspace in view */}
```

Props: `name` (the product's own unless told), `line`, `size` (`28` | `32`).
