# Who owns which file

Meridian manages a fixed set of files in a project, and `zz-meridian update` touches only those. Everything else is the
team's. This list is the rule the classifier itself uses, rendered from the zz-meridian package's own source: it changes with
the package, never by an edit here.

<!-- BEGIN:ownership -->
- Managed: the payload files under `tokens/`, `src/styles/` and `src/components/`, except each component's `preview.tsx`; each card's README is Meridian's too, next to its component.
- Managed: the distributed scripts under `scripts/`, except `scripts/verify.config.ts`, the size baseline `optional:scripts/verify.baseline.json` (first-load JS and the HTML of each page) and a team-local `optional:scripts/check.local.ts`.
- Managed: the library helpers `src/lib/cn.ts`, `src/lib/format.ts`, `src/lib/format-date.ts`, `src/lib/calendar-date.ts`, `src/lib/period.ts`, `src/lib/color.ts`, `src/lib/host.ts`, `src/lib/preferences.ts`, `src/lib/csv.ts`, `src/lib/safe-markdown.ts`, `src/lib/logo.ts`, `src/lib/collection.ts`, `src/lib/explore.ts`, `src/lib/live.ts`, `src/lib/shared-context.ts`, `src/lib/agent-guidance.ts`, `src/lib/insight.ts`, `src/lib/facts.ts`, `src/lib/rank.ts`, `src/lib/sort.ts`, `src/lib/contrast-pairs.ts`, `src/lib/app-contract.ts` (the types `src/app.config.ts` is checked against), `src/lib/kept.ts`, `src/lib/kept-nav.ts`, `src/lib/kept-cookie.ts` and `src/lib/kept-server.ts` (offline reading and clearing kept pages), `src/lib/app-icon.ts` (the shared drawing for the install icons and the launch picture) and `src/lib/launch.ts` (the iPhone launch screens), and the assistant prompt `src/lib/assistant/prompt.ts`.
- Managed: the three `src/logic/` helpers a shipped component imports — `src/logic/after-start.ts`, `src/logic/derivations.ts` and `src/logic/summarise.ts` — so a payload's cards build in an adopted project; every other module under `src/logic/` is the team's.
- Managed: `src/views/console-chrome.tsx`, `tests/setup.ts` and `public/sw.js` (the offline service worker); and, on the `create` route, every top-level test file a release ships. This release ships only `tests/setup.ts`, so in a project it set up `optional:tests/examples/` and every test the team writes are the team's; a test an older release shipped is removed by an update because that release made it Meridian's.
- Managed: `optional:scripts/package.json`, only when the adopt or create that set the project up generated it for this project shape.
- Managed: both installed skill trees, `optional:.agents/skills/zz-meridian/` and `optional:.claude/skills/zz-meridian/`, taken from the release's skill payload.
- Managed: the brand token and stylesheet paths under `tokens/` and `src/styles/` that the release generated from the recorded brand.
- Started, on the `create` route only: the shell files of `app/` that import only packages, managed modules, `src/app.config.ts`, each other, and the shipped fonts and styles — `app/layout.tsx`, `app/manifest.ts`, `app/icon.ts`, `app/icons/[icon]/route.tsx`, `app/launch/[image]/route.tsx`, `app/embed/layout.tsx` and the `app/offline/` files. An update replaces one that is still exactly what the recorded release wrote, adds one the new release ships where none stood, and leaves one the team changed or deleted byte for byte with no conflict to resolve; a keep entry for one is valid. When the team changed one or has its own file where the release adds one, and the release changed or added its own copy, the report names it for information only. A project whose app is under `optional:src/app/` gets no started file under `app/`, replaced or added. They stay the project's and are never recorded in the manifest.
- Team-owned: every other product path, for example `src/app.config.ts`, `optional:src/views/`, `optional:src/data/`, `optional:src/logic/`, `optional:app/`, `optional:docs/`, `AGENTS.md` and `package.json`.
- Team-preserved: a path that was once recorded but is no longer managed, and any team file inside a managed folder, is never changed or deleted by an update.
- Kept: a path in the keep register (`optional:.meridian/keep.json`) is left as the team has it. When the new release removes it, it is retired-kept: still left, and recorded as retired.
<!-- END:ownership -->

Run `npx zz-meridian@latest update --dry-run` to see how each file is classified before anything changes.
