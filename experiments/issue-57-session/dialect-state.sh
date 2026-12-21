#!/usr/bin/env bash
# Isolate emitter storage from the grammar tables. Pass 99422d46 to replay
# the argument/closure collision, or no revision to test the working tree.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
source_file() {
  if [[ -n ${revision:-} ]]; then
    git show "$revision:rust/src/formal/$1.rs"
  else
    cat "rust/src/formal/$1.rs"
  fi
}
revision=${1:-}
{
  echo '#![allow(dead_code, unused_imports)]'
  echo 'use std::any::{Any, TypeId}; use std::collections::HashMap;'
  echo 'mod source { use super::*;'
  source_file dialects/mod | sed -n '/^pub(super) struct DialectState/,$p' |
    sed -n '/^pub(super) struct DialectState/{i #[derive(Default)]
    }; /^\/\/\/ The writing steps/,$!p'
  echo 'pub struct Emitter {'
  source_file emitter | sed -n '/^    state: /p'
  echo '} impl Emitter { pub fn new() -> Self { Self {'
  source_file emitter | sed -n '/^            state: /p'
  echo '} }'
  source_file emitter | sed -n '/^    pub(crate) fn state</,/^    }$/p; /^    pub(crate) fn current_state</,/^    }$/p'
  cat <<'RUST'
} }
#[derive(Default)]
struct JavaCallables(Vec<String>);
#[derive(Default)]
struct ProcessArguments(bool);
fn main() {
    let mut emitter = source::Emitter::new();
    emitter.state::<ProcessArguments>().0 = true;
    emitter.state::<JavaCallables>().0.push("closure$0".to_owned());
    assert!(emitter.state::<ProcessArguments>().0, "lost process argument setup");
    assert_eq!(emitter.current_state::<JavaCallables>().unwrap().0, ["closure$0"]);
}
RUST
} >"$tmp/state.rs"
rustc --edition 2024 "$tmp/state.rs" -o "$tmp/repro"
"$tmp/repro"
echo 'Java callable declarations and argument setup survived interleaving.'
