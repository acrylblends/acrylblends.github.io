#!/usr/bin/env bash
# entry.sh <site-worktree> — build the interface and refresh the registry entry.
#
# The one trap this script exists for: frontend/.gitignore ignores dist, so a plain rsync of the tree followed by
# `git add` leaves the built UI out of the published entry and a store install shows a blank canvas. The script
# builds, copies with that file removed, and prints what it did.
set -euo pipefail
SITE="${1:?usage: scripts/entry.sh <acrylblends.github.io worktree>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENTRY="$SITE/registry/blends/acrylblends.daw"

(cd "$ROOT/frontend" && npm run build >/dev/null)

rm -rf "$ENTRY"
mkdir -p "$ENTRY"
rsync -a \
  --exclude '.git' --exclude 'node_modules' --exclude '.acryl' --exclude '.acrylblends' \
  --exclude 'backend/.venv' --exclude 'backend/data' --exclude 'backend/logs' --exclude 'backend/.env' \
  --exclude 'frontend/node_modules' --exclude '.DS_Store' --exclude 'assets/logo/*' --exclude 'desktop' \
  --exclude 'external/sa3-server/.venv' --exclude 'specs' \
  "$ROOT"/ "$ENTRY"/

mkdir -p "$ENTRY/assets/logo"
cp "$ROOT/assets/logo/acryldaw-logo-512.png" "$ENTRY/assets/logo/" 2>/dev/null || true
find "$ENTRY" -name ".gitignore" -delete

# The docs assets the registry page reads from docs/ (the portal itself lives in docs/).
cp "$ROOT"/docs/screenshots/*.png "$ENTRY/docs/screenshots/" 2>/dev/null || true
for f in home create library editor mixer models frame docs sketch samples sections library-drawer section-controls theme-light theory onboarding diagnostics automation templates empty-editor piano-roll score-dialog prompt-history tour request-details reference rtl external-change chart piano theory-identify chart-backing scratch roll record tempo-map harmony harmony-voicings sheet; do
  cp "$ROOT/docs/screenshots/$f.png" "$ENTRY/docs/$f.png" 2>/dev/null || true
done
cp "$ROOT/docs/screenshot.png" "$ENTRY/docs/screenshot.png" 2>/dev/null || true
cp "$ROOT/docs/demo.mp4" "$ROOT/docs/demo.gif" "$ROOT/docs/screenshots.json" "$ENTRY/docs/" 2>/dev/null || true

echo "entry written: $ENTRY"
echo "built UI files: $(find "$ENTRY/frontend/dist" -type f 2>/dev/null | wc -l | tr -d ' ')"
echo "next: registry-index, build the site, commit registry/ (dist included — the entry has no .gitignore now)"
