# UT-16.7 array bindings, writes and aliases

The [experiment](../../../../../../experiments/issue-89/container-mutations.mjs)
uses the JavaScript translator and every registered formal target. It expands
47 defaults and 19 explicit editions, keeping each distinct even when the
writer produces identical bytes. Eight sources are JavaScript. The ninth
uses PHP value assignment to test copying in the opposite direction.

Run from the repository root with Node, /usr/bin/python3, PHP, Ruby and Perl.

```sh
node --max-old-space-size=70 experiments/issue-89/container-mutations.mjs --native > container-mutations.jsonl
```

The command currently exits 1 because 64 translations are rejected. It
writes one JSON object per direction to stdout and one summary per probe
to stderr. Omitting `--native` runs just the translation and read-back checks.
Each translated program must read back with no `meaningDifference`. A throw
during translation, failed read-back, differing tree or incorrect native
result makes the run fail. The native check first validates each original
against its specified output. For the five default interpreters it runs
each available translation separately and checks exit status zero, exact
stdout including line endings and empty stderr. Explicit older editions
receive only the grammar check.

| Probe | Expected lines | Equal Meta | Rejected | Matching native translations |
| --- | --- | ---: | ---: | ---: |
| Store through a constant binding | 7 | 66 | 0 | 5 |
| Rebind a mutable name | 8 | 65 | 1 | 5 |
| Store through an alias | 7 | 66 | 0 | 5 |
| Read through an alias | 7 | 66 | 0 | 5 |
| Store through two aliases | 7 | 66 | 0 | 5 |
| Rebind then store through the old alias | 8, 7 | 66 | 0 | 5 |
| Store before rebinding, then read both allocations | 7, 7, 8 | 66 | 0 | 5 |
| Append through an alias and read the original length | 3 | 3 | 63 | 1 |
| Store into a PHP copy | 1 | 66 | 0 | 5 |
| **Total** | | **530** | **64** | **41** |

## Failures and scope

Before the fix the first eight probes tested locally (all rows except
store before rebinding) had seven incorrect native translations despite
equal Meta. PHP copied the three shared JavaScript examples. JavaScript,
Python, Ruby and Perl shared the PHP copy. A further probe found a write
before rebinding could print 1 then 7 in PHP where JavaScript printed 7
twice. The final version also prints the replacement's first element, 8.

Both readers now resolve straight-line local array aliases before target
selection. They direct access to the allocation that each name refers to
at that statement. A replacement literal gets a fresh name after evaluating
its initializer. Stores mark the owning array's elements writable. PHP
copies can materialize an independent pristine literal of scalar constants.
The rule leaves other cases alone, including calls, branching, growth,
reassignment from an existing binding and PHP snapshots after mutation.

The remaining growth probe reads back only in the three JavaScript profiles.
61 profiles reject the unresolved `ys.push` member, Agda rejects array
operations and SQL rejects the program. SQL also rejects plain rebinding.
Grammar agreement alone cannot verify target ownership, successful native
compilation or behavior outside the executed sample.

The [JavaScript tests](../../../../../../js/tests/container-mutations.test.js)
passed with `bun test js/tests/container-mutations.test.js`. The
[Rust tests](../../../../../../rust/tests/array_growth/container_mutations.rs)
are registered under `cargo test --test array_growth container_mutations`.
Rust formatting was checked locally. Rust compilation and execution remain
unverified here.
