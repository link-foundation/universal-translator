# Competing readings inside a formal language

The [experiment](../../../experiments/issue-16-formal-readings.mjs) measures
occurrences of the same spelling in different grammatical roles. Each
observation is a site in source code. A loop contributes its body once,
regardless of the number of iterations.

| Language   | Negative literal | Subtraction | Array literal | Index read | Index write |
| ---------- | ---------------: | ----------: | ------------: | ---------: | ----------: |
| JavaScript |               11 |           9 |            10 |          5 |           2 |
| Python     |               11 |          10 |            12 |          2 |           2 |

In the JavaScript sample, 11 of 20 minus signs introduce a negative literal.
In Python, 11 of 21 do. Opening brackets introduce an array literal at
10 of 17 JavaScript sites and 12 of 16 Python sites. The remaining brackets
index an existing array. For example, the Python solution to Hailstone
sequence uses `[0]` to construct a list, reads `lengths[low]` and writes
`lengths[start]`. A global preference for the most frequent role would
misread both of those indexing operations.

## Sample and checks

The [pinned fixture](../../../rust/tests/fixtures/formal-readings.json)
contains the complete JavaScript and Python solutions for each of ten
[repository task contracts](../../../examples/rosetta/README.md). The
contracts are independently written solutions. Page IDs and revisions
identify the tasks. SHA-256 digests pin the exact UTF-8 solution texts.

The sample pairs the same tasks across languages. It covers two sorts
(121 and 625), sum of squares (780), Fibonacci (1022), greatest element
(1216), factorial (1331), string concatenation (1595), dot product (3854),
Hailstone sequence (3965) and temperature conversion (9255). These tasks
were chosen to exercise several grammatical roles. The proportions describe
only those solutions and cannot estimate how often people use each reading
in general code.

The experiment compares hand counts for each program with nodes from the
initial parse. Negative numeric literals already carry a signed value.
Subtraction is binary. Bracket sites become array literals, index expressions
or indexed assignments. Both engines independently require the total for
each spelling to equal its count of symbol tokens. This excludes punctuation
in comments and strings and keeps decrement separate from subtraction.
Counting before loop or array rewrites preserves the original sites.

Two of the ten tasks also isolate a type-dependent reading. In each
language, the Fibonacci and string concatenation solutions each contain
exactly one `+` token. Both initially parse as binary addition. After
inference, the Fibonacci expression is integer addition and the other
expression joins text in an interpolation. The tests check both stages.
This paired contrast has one example per meaning per language. It is
separate from the complete minus and bracket counts. Syntax and types
resolve all these cases, so the translator continues to use that context
when choosing a meaning.

## Reproduction

Run these commands at the repository root. All inputs are local. The
experiment parses the sources without running the programs.

```sh
node experiments/issue-16-formal-readings.mjs --check
bun test js/tests/formal-readings.test.js
cargo test --locked --test concrete_syntax formal_readings
```

Omit `--check` to print the complete snapshot. The JavaScript test compares
the regenerated snapshot with the pinned bytes. The
[Rust test](../../../rust/tests/concrete_syntax/formal_readings.rs)
independently parses the packaged snapshot and checks the per-program
labels, token totals, inferred meanings and language totals.
