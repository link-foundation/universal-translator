#!/usr/bin/env bash
# Match tests/defs.bzl errors_test. Translation can change spans, but must
# preserve the ordered error messages and the compiler's refusal status.
set -euo pipefail
work=$1
shift
root="$RATTLE_LIBRARY/../tests/dialect"
shopt -s globstar nullglob
cases=("$root"/**/*.stderr)
if (( ${#cases[@]} == 0 )); then
  echo "Missing Rattle diagnostic fixtures in $root" >&2
  exit 1
fi
for expected in "${cases[@]}"; do
  path=${expected#"$root/"}
  inputs=("${expected%.stderr}".{rs,rt})
  source_file=${inputs[0]}
  if [[ ! -f $source_file ]]; then
    source_file=${inputs[1]}
  fi
  dependencies=()
  case "${path%/*}" in
    conditions/gauges) dependencies+=(gauges) ;;
    dyn_impls/shapes) dependencies+=(shapes) ;;
  esac
  dependencies+=(core)
  if [[ $path != inherent_impls/* ]]; then
    dependencies+=(std)
  fi
  args=()
  for dep in "${dependencies[@]}"; do
    args+=(--interface "$work/$dep.rti" --codegen-interface "$work/$dep.rtc")
  done
  translated="$work/${source_file##*/}"
  node bin/universal-translator.js translate rattle rattle "$source_file" --all-or-nothing >"$translated"
  status=0
  "$@" object --baseline --crate-name app --threads 1 --output /dev/null \
    "${args[@]}" "$translated" 2>"$work/errors" || status=$?
  if [[ $status != 1 ]]; then
    cat "$work/errors" >&2
    echo "Expected Rattle to reject $path with status 1, got $status" >&2
    exit 1
  fi
  grep '^error:' "$expected" >"$work/expected-messages"
  sed -n '/^error:/p' "$work/errors" >"$work/actual-messages"
  if ! diff -u "$work/expected-messages" "$work/actual-messages"; then
    echo "Changed Rattle diagnostics for $path" >&2
    cat "$work/errors" >&2
    exit 1
  fi
  echo "Matched Rattle diagnostics for $path"
done
