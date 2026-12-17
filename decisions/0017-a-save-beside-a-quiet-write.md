# 0017 · A save beside a quiet write can take its token

Date: 2026-12-17 · Status: accepted

## Context

Some writes are made by the app itself, such as the live refresh and the offline sign-out, and are wrapped in
`quietWrites` so a connection drop raises no save toast for a person. `quietWrites` pushes a token, and the `fetch`
wrapper takes the oldest token to silence one Server Action request. The token is not tied to the request the wrapped
call starts.

The `'online'` probe listener has been removed, but the ordering window remains. A person's save that starts between
`quietWrites` wrapping a request and that request's own `fetch` can take the token first. The person's save is then
silent when it fails, while the quiet write can raise the save toast instead.

## Decision

Keep the token queue in this release and record the limit. Do not add another timing listener to narrow it: a save and a
quiet write can still arrive in the same tick, and the fix belongs in the request, not in a probe.

## Consequences

A save made at the same moment as a quiet write can fail without its toast, and a quiet write can show the message meant
for a save. Neither case loses or repeats the write, and the person can still retry. A later change should bind each
quiet token to its request, or remove the shared queue.
