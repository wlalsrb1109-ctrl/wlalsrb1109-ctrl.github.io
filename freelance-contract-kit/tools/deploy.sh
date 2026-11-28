#!/usr/bin/env bash
# Publish Contract & NDA Kit into the root GitHub Pages site.
#
# Live site: https://wlalsrb1109-ctrl.github.io/freelance-contract-kit/
#
# The tool lives in a subfolder of the root site repository
# (wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io), which GitHub Pages serves from its
# `main` branch, next to quote-sow-kit/ and freelance-invoice-kit/.
#
# The script exports only the public files into a temporary clone of the root site,
# replaces the freelance-contract-kit/ folder and pushes. Nothing else in the hub is touched.
#
#   bash tools/deploy.sh              # dry run: runs the checks, prints what would ship
#   DRY_RUN=0 bash tools/deploy.sh    # commit + push, wait for HTTP 200
set -euo pipefail

cd "$(dirname "$0")/.."
OWNER="${GITHUB_OWNER:-wlalsrb1109-ctrl}"
SITE_REPO="${GITHUB_SITE_REPO:-wlalsrb1109-ctrl.github.io}"
DIR="${TOOL_DIR:-freelance-contract-kit}"
URL="https://$OWNER.github.io/$DIR/"
DRY_RUN="${DRY_RUN:-1}"

echo "→ checks"
python3 tools/test_core.py | tail -1
python3 tools/test_ui.py | tail -1
python3 tools/validate.py | tail -1

PUBLIC_FILES=(
  index.html guide.html pro.html about.html privacy.html terms.html 404.html
  README.md robots.txt sitemap.xml .nojekyll
)
PUBLIC_DIRS=(assets tools)

[ -f assets/img/og-image.png ] || { echo "missing assets/img/og-image.png (run tools/generate_og.py)" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

EXPORT="$TMP/$DIR"
mkdir -p "$EXPORT"
for f in "${PUBLIC_FILES[@]}"; do cp -a "$f" "$EXPORT/$f"; done
for d in "${PUBLIC_DIRS[@]}"; do
  mkdir -p "$EXPORT/$d"
  (cd "$d" && find . -type f ! -path '*/__pycache__/*' ! -name '*.pyc' -print0 | xargs -0 -I{} cp --parents {} "$EXPORT/$d/")
done

cat > "$EXPORT/.gitignore" <<'EOF'
__pycache__/
*.pyc
.DS_Store
EOF

# Refuse to publish anything that is not a static site file.
if find "$EXPORT" -type f \( -name '*.zip' -o -name '*.xlsx' -o -name '*.docx' -o -name '*.key' -o -name '.env' \) | grep -q .; then
  echo "refusing to publish: unexpected binary or secret file in the export" >&2
  exit 1
fi

echo "→ export ready ($(find "$EXPORT" -type f | wc -l | tr -d ' ') files, $(du -sh "$EXPORT" | cut -f1))"

if [ "$DRY_RUN" != "0" ]; then
  echo "→ dry run; files that would ship under $DIR/:"
  (cd "$EXPORT" && find . -type f | sort | sed 's/^\.\///')
  echo "→ set DRY_RUN=0 to push to $OWNER/$SITE_REPO"
  exit 0
fi

command -v git >/dev/null || { echo "git is required" >&2; exit 1; }

echo "→ cloning $OWNER/$SITE_REPO"
git clone -q --depth 1 "https://github.com/$OWNER/$SITE_REPO.git" "$TMP/hub"

rm -rf "$TMP/hub/$DIR"
cp -a "$EXPORT" "$TMP/hub/$DIR"

cd "$TMP/hub"
git add -A
if git diff --cached --quiet; then
  echo "→ nothing changed in $DIR/; hub untouched"
  exit 0
fi
git -c user.name="wlalsrb1109-ctrl" -c user.email="wlalsrb1109@gmail.com" \
    commit -q -m "Publish $DIR (contract & NDA generator)"
echo "→ pushing to $OWNER/$SITE_REPO main"
git push -q origin HEAD:main

echo "→ waiting for the Pages build"
for _ in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$URL" || true)
  if [ "$code" = "200" ]; then
    # a 200 can be the previous build: wait for the new file set to answer too
    probe=$(curl -s -o /dev/null -w "%{http_code}" "${URL}assets/js/contract-core.js" || true)
    [ "$probe" = "200" ] && { echo "✓ live: $URL"; exit 0; }
  fi
  sleep 10
done
echo "… still building. Check: gh api repos/$OWNER/$SITE_REPO/pages/builds/latest"
