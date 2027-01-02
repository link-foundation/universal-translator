#!/usr/bin/env bash
# Run with scripts/with-rattle.sh on a machine with room for the logic checker.
set -euo pipefail
ulimit -c 0
ulimit -s 65536
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

runner=()
if [[ -n ${RATTLE_QEMU:-} ]]; then
  runner=("$RATTLE_QEMU" -s 67108864 -cpu max)
fi
compiler=("${runner[@]}" "${RATTLE:-rattle}")

# Build the same claims module the proof step consumes. The executable
# includes an unproved driver and tests both paths through checked().
run_claims() {
  cat >"$work/driver.rt" <<'EOF'
fn main() -> u8 {
    if claims::checked(-7) == -7 && claims::checked(0) == 0 && claims::checked(42) == 42 {
        42
    } else {
        1
    }
}
EOF
  node bin/universal-translator.js translate rattle rattle "$work/driver.rt" --all-or-nothing >"$work/main.rt"
  local variant source driver status
  for variant in original translated; do
    if [[ $variant == original ]]; then
      source=examples/rattle/claims/src/lib.rt
      driver="$work/driver.rt"
    else
      source="$work/claims/src/lib.rt"
      driver="$work/main.rt"
    fi
    "${compiler[@]}" build --unproved --threads 1 --crate-name probe \
      --output "$work/probe-$variant" "claims=$source" "probe=$driver,claims"
    status=0
    "${runner[@]}" "$work/probe-$variant" || status=$?
    if [[ $status != 42 ]]; then
      echo "Expected $variant claims probe to exit 42, got $status" >&2
      exit 1
    fi
    echo "Executed $variant claims probe with exit status $status (unproved build)"
  done
}

# Exercise a known invalid signed equality proof in a disposable project.
# An unrelated compiler failure or a missing proof must fail this check.
reject_bad_proof() {
  local bad="$work/invalid/claims" errors="$work/proof-errors" status=0
  mkdir "$work/invalid"
  cp -R "$work/claims" "$bad"
  sed 's/^  prove = λ _[.] refl;$/  prove = λ known. omega;/' \
    "$work/claims/proofs/Lib.antt" >"$bad/proofs/Lib.antt"
  grep -Fxq '  prove = λ known. omega;' "$bad/proofs/Lib.antt"
  node scripts/rattle-project.mjs verify "$bad" >"$errors" 2>&1 || status=$?
  if [[ $status != 1 ]] ||
    ! grep -Fq "error: \`omega\` does not read the goal: it is a path with its ends in \`ℤ\`" "$errors" ||
    ! grep -Fq 'checked-claim-0' "$errors" ||
    ! grep -Fq '/claims/proofs/Lib.antt:' "$errors"; then
    cat "$errors" >&2
    echo "Expected rejection of the invalid signed equality proof" >&2
    exit 1
  fi
  echo 'Rejected the invalid omega proof of checked-claim-0 in claims/proofs/Lib.antt'
}

# Exercise the executable without loading the proof libraries on small machines.
if [[ ${1:-} == --runtime-only ]]; then
  node scripts/rattle-project.mjs translate examples/rattle/claims "$work/claims"
  run_claims
  exit 0
fi

# The sliced core proof takes longer than the freestanding checks and the
# dialect suite combined. Run these suites independently in CI.
suite=${RATTLE_SUITE:-all}
case "$suite" in
  all|contracts|core|dialect|language|proofs|language-proofs) ;;
  *) echo "Unknown Rattle suite $suite" >&2; exit 2 ;;
esac
programs="$RATTLE_LIBRARY/../tests/programs"

verify_executable() {
  local project=$1 expected=$2
  shift 2
  node scripts/rattle-project.mjs verify "$project" "$@" --executable "$project.bin"
  run_verified "$project" "$expected"
}

run_verified() {
  local name=${1##*/} expected=$2 status=0
  (ulimit -s 8192; "${runner[@]}" "$1.bin" </dev/null >"$work/stdout") || status=$?
  if [[ -s "$work/stdout" ]]; then
    echo "Unexpected output from verified $name" >&2
    exit 1
  fi
  if [[ $status != "$expected" ]]; then
    echo "Expected verified $name to exit $expected, got $status" >&2
    exit 1
  fi
  echo "Executed verified $name with exit status $status"
}

translate_entry() {
  mkdir -p "$work/$1/src"
  node bin/universal-translator.js translate rattle rattle \
    "$RATTLE_LIBRARY/../tests/main/$1.rt" --all-or-nothing >"$work/$1/src/main.rt"
}

if [[ $suite == contracts || $suite == all ]]; then
  # Only freestanding crates can be checked without a compiled core library.
  # Translate every source file. Verify the result against the original AnTT proof.
  for crate in block claims counter even limit metrics model pair relay score source status identity; do
    source_dir="examples/rattle/$crate"
    node scripts/rattle-project.mjs translate "$source_dir" "$work/$crate"
    if [[ $crate == claims || $crate == even ]]; then
      node scripts/rattle-project.mjs verify "$work/$crate"
    elif [[ $crate != identity && $crate != limit ]]; then
      node scripts/rattle-project.mjs check "$work/$crate"
    fi
  done
  run_claims
  reject_bad_proof

  # Build and prove both providers before checking their public re-exports.
  node scripts/rattle-project.mjs translate examples/rattle/api "$work/api"
  node scripts/rattle-project.mjs verify "$work/api" --dependency "$work/identity" --dependency "$work/limit"

  # A hand-proved block at a higher logic level. Its label links the translated
  # assignment to both Invariants.antt and the original separation proof.
  mkdir "$work/levels"
  for name in block claim inherits app; do
    node scripts/rattle-project.mjs translate "$programs/levels/$name" "$work/levels/$name"
  done
  node scripts/rattle-project.mjs verify "$work/levels/block"

  # These upstream program_test targets both specify status 7. Run the
  # executable produced by the verdict, including the proved dependency.
  for name in claim app; do
    deps=()
    if [[ $name == app ]]; then
      deps=(--dependency "$work/levels/inherits")
    fi
    verify_executable "$work/levels/$name" 7 "${deps[@]}"
  done

  translate_entry alias
  verify_executable "$work/alias" 7
fi

if [[ $suite == core || $suite == all ]]; then
  # Both unit and never resolve abort through core's prelude. Share only
  # the provider's contracts, interfaces, layouts and checked theorem.
  translate_entry unit
  translate_entry never
  prover="$RATTLE_LIBRARY/../tests/prover"
  node scripts/rattle-project.mjs translate "$programs/levels/lists" "$work/lists"
  node scripts/rattle-project.mjs translate "$prover/scalars/limits" "$work/limits"
  node scripts/rattle-project.mjs translate "$prover/doubled" "$work/doubled"
  # These program_test targets require only core. Preserve each target's
  # exit code and validate its own proofs, including the 128-bit addition.
  language=(cyclic_impls derefs erased_runs held_impls maybe_nan nested_linear operators unsafe_bounds wide)
  binaries=()
  for name in "${language[@]}"; do
    node scripts/rattle-project.mjs translate "$RATTLE_LIBRARY/../tests/language/$name" "$work/$name"
    binaries+=(--verify-binary "$work/$name=$work/$name.bin")
  done
  verify_executable "$work/doubled" 7 --dependency "$RATTLE_LIBRARY/core" \
    --verify-library "$work/lists" --verify-library "$work/limits" \
    --verify-binary "$work/never=$work/never.bin" --verify-binary "$work/unit=$work/unit.bin" \
    "${binaries[@]}"
  # never.rt calls abort() immediately. tests/defs.bzl defines PANICKED
  # as the shell status for SIGILL. Core dumps are disabled above.
  run_verified "$work/never" 132
  run_verified "$work/unit" 0
  for name in "${language[@]}"; do
    case "$name" in
      unsafe_bounds) expected=1 ;;
      wide) expected=7 ;;
      *) expected=0 ;;
    esac
    run_verified "$work/$name" "$expected"
  done
fi

if [[ $suite == language || $suite == language-proofs || $suite == all ]]; then
  node scripts/check-rattle-language.mjs "$work/language"
fi

if [[ $suite == proofs || $suite == language-proofs || $suite == all ]]; then
  node scripts/rattle-language-proofs.mjs "$work/proofs"
fi

if [[ $suite != dialect && $suite != all ]]; then
  exit 0
fi

# The Rust dialect relies on core for checked arithmetic. Build the same
# interface as //library/core once. These panic fixtures must never be run.
# Match the pinned bazel/rules.bzl interface step. Only direct dependencies
# supply signatures and layouts. The compiler adds no implicit core here.
library_interface() {
  local crate=$1 dep
  local -a sources=()
  shift
  for dep in "$@"; do
    sources+=(--interface "$work/$dep.rti" --codegen-interface "$work/$dep.rtc")
  done
  "${compiler[@]}" interface --crate-name "$crate" --library-crates "$crate" --threads 1 \
    --output "$work/$crate.rti" --codegen-output "$work/$crate.rtc" \
    "${sources[@]}" "$RATTLE_LIBRARY/$crate/src/lib.rt"
}
library_interface core
for name in add divide divide_by_literal from_macro generic index index_by_path index_mut_by_path late_poll multiply range remainder shift signed_add signed_subtract subtract wide_shift wide_shift_back word_shift; do
  mkdir -p "$work/$name/src"
  node bin/universal-translator.js translate rattle rattle \
    "$RATTLE_LIBRARY/../tests/dialect/panics/$name.rt" --all-or-nothing >"$work/$name/src/main.rt"
  node scripts/rattle-project.mjs check "$work/$name" --interface "$work/core.rti"
done

# Exercise exported macros across crate and dialect boundaries. The upstream
# program has no proofs. Check both crates through MIR without running them.
fixture="$RATTLE_LIBRARY/../tests/dialect/macros"
node scripts/rattle-project.mjs translate "$fixture/writers" "$work/writers"
node scripts/rattle-project.mjs translate "$fixture" "$work/macros"
node scripts/rattle-project.mjs check "$work/writers" --interface "$work/core.rti"
"${compiler[@]}" interface --crate-name writers --threads 1 --interface "$work/core.rti" \
  --output "$work/writers.rti" "$work/writers/src/lib.rt"
library_interface global core
library_interface os core
library_interface access core os
library_interface alloc core global
library_interface heap core access os
library_interface std core access alloc global heap os
# The full upstream Stack implementation includes all of Slot, Model, specs
# and proofs. Prebuilt interfaces only support checking through MIR.
node scripts/rattle-project.mjs translate "$programs/by_hand/slots" "$work/slots"
node scripts/rattle-project.mjs check "$work/slots" --interface "$work/core.rti" --interface "$work/std.rti"
node scripts/rattle-project.mjs translate "$RATTLE_LIBRARY/../tests/arrays/parameters" "$work/parameters"
node scripts/rattle-project.mjs check "$work/parameters" --interface "$work/core.rti" --interface "$work/std.rti"
# Module-scoped ghost imports, macro-generated members, local async items
# and lower-case record names from upstream's theorem-checking corpus.
for name in doubled imports scalars/limits; do
  output="$work/prover-${name##*/}/${name##*/}"
  mkdir -p "${output%/*}"
  node scripts/rattle-project.mjs translate "$RATTLE_LIBRARY/../tests/prover/$name" "$output"
  deps=(--interface "$work/core.rti")
  case "$name" in
    imports) deps+=(--interface "$work/std.rti") ;;
    scalars/limits) deps+=(--codegen-interface "$work/core.rtc") ;;
  esac
  node scripts/rattle-project.mjs check "$output" "${deps[@]}"
done
node scripts/rattle-project.mjs check "$work/macros" --interface "$work/core.rti" \
  --interface "$work/std.rti" --interface "$work/writers.rti"

# Exercise explicit type arguments in a library with checked postconditions.
mkdir -p "$work/sure/src"
node bin/universal-translator.js translate rattle rattle \
  "$RATTLE_LIBRARY/../tests/dialect/unwrapping/src/sure.rt" --all-or-nothing >"$work/sure/src/lib.rt"
node scripts/rattle-project.mjs check "$work/sure" --interface "$work/core.rti" --interface "$work/std.rti"

# Check array storage, borrows, associated types and method bodies with the pinned compiler.
dialect_crates=(
  long_arrays boxed_lookup borrowed_cow empty_slices open_number mixed
  shared_witness own_index default_methods two_step_projection inner_bounds
  repeated_parts generic_threads threads local_structs projected_members
  function_names once closure_bounds sizes shared_statics bounded_defaults
  pointers resetting_patterns moves function_addresses boxes boxes/indexed kept_temporaries
  locals patterns clones returned bounds trait_results rules function_pointers
  raw_reads raw_writes corners real_types/makers real_types/users field_order/held
  field_order numbers varint iterators dyn_bindings early_return rs_files
  module_paths conditions/modules exports/handlers renaming loose lent_results
  lent_text dyn_ids locations/below locations nested_readers objects/calls
  type_names type_names/constants handlers opened_boxes bounds/of_methods own_supertraits
  accepted/slice_callbacks accepted/invariant_recursion accepted/unused_contents accepted/static_supertraits accepted/associated_lengths
  views joins messages same_room awaited pinned_captures constants conditions/gauges conditions/assertions/released
  elements late_temporaries tree_model dyn_impls/shapes dyn_impls scopes/shelf scopes
  inferred_operands erased_attributes conditions skipped constants/text upcasts/in_numbers upcasts/lengths shadowed_impls gen_name statement_calls macro_signs implicit_bounds unsized_paths late_casts compound_assignments kept_across_loops labeled_tails printing_closures unwrapping queries
  written_futures/timers written_futures async_blocks polls visible_in executor patterns/taken_apart
  accepted/borrowed_calls accepted/compared_arrays accepted/idle_parts accepted/initializer_projections
  accepted/older_patterns accepted/shared_recursion accepted/tuple_keys
  boxed_number by_less chained_arguments cloned_closures compared_pointers conditions/assertions
  downcasts dyn_aliases earliest expected_closures exports
  inferred_homes/declares inferred_homes/implements inferred_homes inherent_impls inner_drops
  kept_handles key_ranges last_semicolon lasting_cells loose_library objects objects/writers
  own_bounds own_queries promised_items shown_pins sorted_by_table upcasts upcasts/narrowed
)
# Upstream has both handlers and exports/handlers. Keep the crate's
# original basename and put every project in a separate parent directory.
dialect_output() {
  printf '%s/dialect-%s/%s' "$work" "${1//\//-}" "${1##*/}"
}
# Four modules in the pinned corpus refer to third-party examples. Resolve
# only these exact links into a temporary copy. General project translation
# rejects symlinks, and the source checkout stays unchanged.
prepare_dialect_source() {
  local root="$RATTLE_LIBRARY/../tests/dialect" target file vendor=rust stage
  source_dir="$root/$1"
  case "$1" in
    scopes) file=src/bodies.rs ;;
    elements) file=src/main.rt ;;
    late_temporaries) file=src/main.rs ;;
    dyn_impls) file=src/main.rs; vendor=downcast-rs ;;
    *) return ;;
  esac
  if [[ ! -L "$root/$1/$file" ]]; then
    return
  fi
  target=$(realpath -e "$root/$1/$file")
  test "$target" = "$(realpath -e "$RATTLE_LIBRARY/../third_party")/$vendor/tests/dialect/$1/$file"
  stage="$work/input-$1"
  mkdir "$stage"
  cp -R -P "$root/$1/src" "$root/$1/BUILD.bazel" "$stage/"
  cp --remove-destination "$target" "$stage/$file"
  source_dir="$stage"
}
for name in "${dialect_crates[@]}"; do
  output=$(dialect_output "$name")
  mkdir -p "${output%/*}"
  prepare_dialect_source "$name"
  node scripts/rattle-project.mjs translate "$source_dir" "$output"
  dependencies=(--interface "$work/core.rti" --interface "$work/std.rti")
  # Use each producer's translated interface and layouts in all consumers.
  imports=()
  case "$name" in
    written_futures) imports=(timers) ;;
    scopes) imports=(shelf) ;;
    dyn_impls) imports=(shapes) ;;
    conditions) imports=(gauges) ;;
    conditions/assertions) imports=(released) ;;
    locations) imports=(below) ;;
    real_types/users) imports=(makers) ;;
    field_order) imports=(held) ;;
    exports) imports=(handlers) ;;
    inferred_homes/implements) imports=(declares) ;;
    inferred_homes) imports=(declares implements) ;;
    local_structs) imports=(access) ;;
  esac
  library=
  case "$name" in
    real_types/makers|field_order/held) library=lib.rt ;;
    written_futures/timers|scopes/shelf|dyn_impls/shapes|conditions/gauges|conditions/assertions/released|locations/below|exports/handlers|inferred_homes/declares|inferred_homes/implements)
      library=lib.rs ;;
  esac
  # A translated producer needs layouts for its own imports as well.
  if [[ -n "$library" || ${#imports[@]} -gt 0 ]] ||
    grep -Eq '^[[:space:]]*const_eval[[:space:]]*=[[:space:]]*True' "$RATTLE_LIBRARY/../tests/dialect/$name/BUILD.bazel"; then
    dependencies+=(--codegen-interface "$work/core.rtc" --codegen-interface "$work/std.rtc")
  fi
  for producer in "${imports[@]}"; do
    dependencies+=(--interface "$work/$producer.rti" --codegen-interface "$work/$producer.rtc")
  done
  # Match the pinned dialect targets' non-default crate settings.
  settings=()
  case "$name" in
    late_temporaries) settings+=(--edition 2021) ;;
    conditions) settings+=(--feature loud) ;;
    conditions/assertions/released) settings+=(--no-debug-assertions) ;;
  esac
  node scripts/rattle-project.mjs check "$output" "${dependencies[@]}" "${settings[@]}"
  if [[ -n "$library" ]]; then
    producer=${name##*/}
    # The compiler flag takes the crate name, unlike the project CLI switch.
    if [[ "$name" == conditions/assertions/released ]]; then
      settings+=(released)
    fi
    "${compiler[@]}" interface --crate-name "$producer" --threads 1 "${dependencies[@]}" "${settings[@]}" \
      --output "$work/$producer.rti" --codegen-output "$work/$producer.rtc" "$output/src/$library"
  fi
done

bash scripts/check-rattle-diagnostics.sh "$work" "${compiler[@]}"

# Match tests/errors/BUILD.bazel. All of these programs must be rejected.
tests="$RATTLE_LIBRARY/../tests"
"${compiler[@]}" interface --crate-name low --threads 1 \
  --interface "$work/core.rti" --codegen-interface "$work/core.rtc" \
  --output "$work/low.rti" --codegen-output "$work/low.rtc" "$tests/language/linked/low/src/lib.rt"
node experiments/issue-89/rattle-dialect.mjs "$tests" --errors --include-rs --pinned \
  --native-errors "$work" "${compiler[@]}"

# Check the translated standard libraries independently. Use only translated
# dependency signatures and layouts, keeping the original interfaces above as
# a control for the dialect tests. No library or fixture is executed.
(
  work="$work/translated"
  mkdir "$work"
  for crate in core access global os alloc heap std arena bump; do
    node scripts/rattle-project.mjs translate-library "$RATTLE_LIBRARY/$crate" "$work/$crate"
  done
  RATTLE_LIBRARY="$work"
  library_interface core
  library_interface global core
  library_interface os core
  library_interface access core os
  library_interface alloc core global
  library_interface heap core access os
  library_interface std core access alloc global heap os
  library_interface arena core
  library_interface bump core
)
