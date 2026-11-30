#!/bin/bash
# One Codex image session at a time (four at once hit 429 Too Many Requests on 2026-11-29); a batch whose pictures are not
# all there is tried again after a pause, up to 3 times (the area entrance round: at most 3 tries per picture). Usage: ./run_batches.sh <set>
cd "$(dirname "$0")"
S=$1
B=("b1 entrance entrance.reset exit.landing")
for b in "${B[@]}"; do
  set -- $b; name=$1; shift
  for try in 1 2 3; do
    missing=(); for i in "$@"; do [ -f "sources/$S--$i.png" ] || missing+=("$i"); done
    [ ${#missing[@]} -eq 0 ] && break
    echo "$(date +%T) $S $name try $try: ${missing[*]}"
    python3 gen.py "$S-$name-t$try" "$S" "${missing[@]}"
    grep -q "429 Too Many" "logs/$S-$name-t$try.codex.txt" && { echo "  429: waiting 10 min"; sleep 600; }
  done
done
echo "$(date +%T) $S done: $(ls sources | grep -c "^$S--")"
