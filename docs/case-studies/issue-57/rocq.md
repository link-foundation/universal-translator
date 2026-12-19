# Rocq term nesting in the catalog

The two Rosetta examples share the same import header. The old assertion printed
only that header, obscuring which program failed. The test now includes the
page number and the parser's rejection details on failure.

At commit 34d387fd, the executor reached depth 93 on page 1122. On page
13343 it reported `nestingDepth` at the workspace limit of 256. The stack
included 48 calls to the silent `ten_level_term` rule. Each nested term could
enter that rule through the cast alternative before reaching the next term.

The composition script now puts the same alternatives directly in both the
cast operand and the ordinary term choice. It keeps the named cast rule and
the original type suffix. Maximum observed depths fell to 78 and 238
respectively with the original four million step budget.

Run these checks from the repository root after materializing the pinned grammar.

```sh
node --max-old-space-size=400 experiments/issue-57-session/trace-rocq.mjs 1122 13343
node --max-old-space-size=400 --test --test-name-pattern='reads Rocq' js/tests/grammar-catalog.test.js
```

The test checks acceptance and exact source reconstruction for both pages,
and covers casts with and without a required type. These checks cover syntax.
They do not typecheck or execute the programs in Rocq.
