#!/usr/bin/env bash
: "${LOG:?Set LOG to a temporary directory}"
set -eu
node experiments/issue-81/compile.mjs "$LOG"
g++ -std=c++17 -Wall -Wextra -Werror -I "$LOG" experiments/issue-81/check.cpp -o "$LOG"/keys
"$LOG"/keys && echo "C++ recursive, static, dynamic and negative assertions passed"
g++ -std=c++17 experiments/issue-81/pointers.cpp -o "$LOG"/pointers
"$LOG"/pointers > "$LOG"/reference.txt
node "$LOG"/pointers.cjs > "$LOG"/translated.txt
diff -u "$LOG"/{reference,translated}.txt
cat "$LOG"/translated.txt
rustc -C debuginfo=0 -C codegen-units=1 "$LOG"/zero.rs -o "$LOG"/zero
"$LOG"/zero
