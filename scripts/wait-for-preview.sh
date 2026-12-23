#!/usr/bin/env bash
# Wait until a new Preview is what every request reaches: wait-for-preview.sh <url>
#
# For up to a minute after it is created, its address can answer without the app,
# or with a page whose scripts are not there yet. It is ready once the sign-in
# page and all of its scripts have answered several times in a row.
set -euo pipefail
url=$1

ready() {
	local page scripts script
	page=$(curl -fsS --max-time 10 -D /tmp/preview-headers "$url/sign-in") || return 1
	grep -qi '^content-security-policy:' /tmp/preview-headers || return 1
	scripts=$(grep -oE '_app/immutable/[^"'\'' )]+\.(js|css)' <<< "$page" | sort -u)
	[ -n "$scripts" ] || return 1
	for script in $scripts; do
		curl -fsS --max-time 10 -o /dev/null "$url/$script" || return 1
	done
}

in_a_row=0
for _ in $(seq 1 60); do
	if ready 2> /dev/null; then in_a_row=$((in_a_row + 1)); else in_a_row=0; fi
	[ "$in_a_row" -ge 5 ] && exit 0
	sleep 2
done
echo "the Preview at $url did not become ready" >&2
exit 1
