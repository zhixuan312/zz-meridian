#!/bin/sh
# Give the public demo its own mark on a copy of this tree: copy .github/demo/icon.svg to public/logo.svg and
# app/icon.svg, remove app/icon.ts, and add `logo: '/logo.svg',` to `app` in src/app.config.ts after its accent line.
# Run from the root of the copy. Only the demo image's Dockerfile runs it; the template stays on its neutral mark.
set -eu

ICON=.github/demo/icon.svg
CONFIG=src/app.config.ts
TMP="$CONFIG.apply.tmp"

if [ ! -f "$ICON" ] || [ ! -f "$CONFIG" ]; then
  echo "apply.sh must run from the root of the Meridian tree" >&2
  exit 1
fi

if ! grep -q "^  accent: " "$CONFIG"; then
  echo "apply.sh: $CONFIG has no accent line to place the logo after" >&2
  exit 1
fi

mkdir -p public
cp "$ICON" public/logo.svg
cp "$ICON" app/icon.svg
rm -f app/icon.ts

trap 'rm -f "$TMP"' 0
awk 'BEGIN { placed = 0 }
     { print }
     !placed && /^  accent: / { print "  logo: '\''/logo.svg'\'',"; placed = 1 }
     END { if (!placed) exit 1 }' "$CONFIG" > "$TMP"

next=$(awk '/^  accent: / { getline; print; exit }' "$TMP")
if [ "$next" != "  logo: '/logo.svg'," ]; then
  echo "apply.sh: could not add the logo line to $CONFIG" >&2
  exit 1
fi
mv "$TMP" "$CONFIG"
