#!/usr/bin/env bash
# Convert a source position into an exit code, with no standard library.
set -euo pipefail
ulimit -c 0
ulimit -s 65536
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
runner=()
if [[ -n ${RATTLE_QEMU:-} ]]; then
  runner=("$RATTLE_QEMU" -s 67108864 -cpu max)
fi
printf 'macro_rules! line { () => { builtin # line }; }\nfn main() -> u8 {\n\n  line!() as u8\n}\n' >"$work/source.rt"
node bin/universal-translator.js translate rattle rattle "$work/source.rt" --all-or-nothing >"$work/translated.rt"
for variant in source translated; do
  "${runner[@]}" "${RATTLE:-rattle}" mir --threads 1 --crate-name observe --output "$work/$variant.rtm" "$work/$variant.rt"
  "${runner[@]}" "${RATTLE:-rattle}" interpret --crate-name observe --output "$work/$variant.out" "$work/$variant.rtm"
  head -1 "$work/$variant.out"
  grep -qx 'returned 4' "$work/$variant.out"
done
