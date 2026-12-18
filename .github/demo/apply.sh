#!/bin/sh
# Give the public demo its own name on a copy of this tree: rename `ZZ Meridian` to `Meridian` in src/app.config.ts.
# Run from the root of the copy. Only the demo image's Dockerfile runs it; the template already carries Meridian's logo
# and icon, so nothing else changes.
set -eu

CONFIG=src/app.config.ts
TMP="$CONFIG.apply.tmp"

if [ ! -f "$CONFIG" ]; then
  echo "apply.sh must run from the root of the Meridian tree" >&2
  exit 1
fi

if ! grep -q "^  name: 'ZZ Meridian',$" "$CONFIG"; then
  echo "apply.sh: $CONFIG has no name line to rename to Meridian" >&2
  exit 1
fi

trap 'rm -f "$TMP"' 0
awk 'BEGIN { renamed = 0 }
     /^  name: '\''ZZ Meridian'\'',$/ { print "  name: '\''Meridian'\'',"; renamed = 1; next }
     { print }
     END { if (!renamed) exit 1 }' "$CONFIG" > "$TMP"

name=$(awk '/^  name: / { print; exit }' "$TMP")
if [ "$name" != "  name: 'Meridian'," ]; then
  echo "apply.sh: could not rename the app in $CONFIG" >&2
  exit 1
fi
mv "$TMP" "$CONFIG"
