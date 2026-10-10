#!/usr/bin/env sh
# Create .env from .env.example with a fresh random value for every placeholder secret
# (`change-me-*`, `whsec_replace_me`, and an empty WEB_SERVICE_KEY). The services refuse
# placeholder secrets in production mode, so a fresh clone needs real ones to run `make full`.
# Never overwrites an existing .env. POSIX sh + coreutils only (no Node/Python needed).
set -eu

src=.env.example
dst=.env
[ -f "$dst" ] && { echo "$dst already exists, leaving it alone"; exit 0; }

rand() { od -An -tx1 -N32 /dev/urandom | tr -d ' \n'; }

tmp="$dst.tmp.$$"
trap 'rm -f "$tmp" "$tmp.next"' EXIT
cp "$src" "$tmp"

# Longest placeholders first, so no placeholder is a prefix of another one being replaced.
tokens=$(grep -o 'change-me[-a-z0-9]*' "$src" | sort -u | awk '{ print length, $0 }' | sort -rn | cut -d' ' -f2)
for t in $tokens; do
  sed "s/$t/$(rand)/g" "$tmp" > "$tmp.next" && mv "$tmp.next" "$tmp"
done
sed -e "s/whsec_replace_me/whsec_$(rand)/" -e "s/^WEB_SERVICE_KEY=\$/WEB_SERVICE_KEY=$(rand)/" \
  "$tmp" > "$tmp.next" && mv "$tmp.next" "$tmp"

mv "$tmp" "$dst"
chmod 600 "$dst"
echo "created $dst with random secrets (ADMIN_EMAIL / ADMIN_PASSWORD are in it)"
