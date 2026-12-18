#!/bin/sh
# Give the public demo its own mark and name on a copy of this tree: copy .github/demo/icon.svg to public/logo.svg
# and app/icon.svg and .github/demo/icon-full.svg to public/app-icon.svg, remove app/icon.ts, add `logo`, `icon` and
# `iconGround` to `app` in src/app.config.ts after its accent line, and rename `ZZ Meridian` to `Meridian`. Run from
# the root of the copy. Only the demo image's Dockerfile runs it; the template stays on its neutral mark and name.
set -eu

ICON=.github/demo/icon.svg
ICON_FULL=.github/demo/icon-full.svg
CONFIG=src/app.config.ts
TMP="$CONFIG.apply.tmp"

if [ ! -f "$ICON" ] || [ ! -f "$ICON_FULL" ] || [ ! -f "$CONFIG" ]; then
  echo "apply.sh must run from the root of the Meridian tree" >&2
  exit 1
fi

if ! grep -q "^  accent: " "$CONFIG"; then
  echo "apply.sh: $CONFIG has no accent line to place the logo, icon and iconGround after" >&2
  exit 1
fi

if ! grep -q "^  name: 'ZZ Meridian',$" "$CONFIG"; then
  echo "apply.sh: $CONFIG has no name line to rename to Meridian" >&2
  exit 1
fi

mkdir -p public
cp "$ICON" public/logo.svg
cp "$ICON" app/icon.svg
cp "$ICON_FULL" public/app-icon.svg
rm -f app/icon.ts

trap 'rm -f "$TMP"' 0
awk 'BEGIN { placed = 0; renamed = 0 }
     /^  name: '\''ZZ Meridian'\'',$/ { print "  name: '\''Meridian'\'',"; renamed = 1; next }
     { print }
     !placed && /^  accent: / { print "  logo: '\''/logo.svg'\'',"; print "  icon: '\''/app-icon.svg'\'',"; print "  iconGround: '\''#5d6499'\'',"; placed = 1 }
     END { if (!placed || !renamed) exit 1 }' "$CONFIG" > "$TMP"

name=$(awk '/^  name: / { print; exit }' "$TMP")
next=$(awk '/^  accent: / { getline; print; exit }' "$TMP")
icon=$(awk '/^  accent: / { getline; getline; print; exit }' "$TMP")
ground=$(awk '/^  accent: / { getline; getline; getline; print; exit }' "$TMP")
if [ "$name" != "  name: 'Meridian'," ]; then
  echo "apply.sh: could not rename the app in $CONFIG" >&2
  exit 1
fi
if [ "$next" != "  logo: '/logo.svg'," ]; then
  echo "apply.sh: could not add the logo line to $CONFIG" >&2
  exit 1
fi
if [ "$icon" != "  icon: '/app-icon.svg'," ]; then
  echo "apply.sh: could not add the icon line to $CONFIG" >&2
  exit 1
fi
if [ "$ground" != "  iconGround: '#5d6499'," ]; then
  echo "apply.sh: could not add the iconGround line to $CONFIG" >&2
  exit 1
fi
mv "$TMP" "$CONFIG"
