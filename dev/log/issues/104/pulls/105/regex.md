# H97.1 regex verification

The [replay log](regex.log.gz) records the failure and rerun commands.
The TypeScript standalone declaration exposed a SQL regression. With no
function in the program the scanner read `fn.body` on an absent function,
leaving 138 of 139 profiles passing. The SQL scanner now declines that
case. The paired literal tests require the SQL predicate to bind
`:subject` and recover the original regex test in JavaScript.

After the fix all 29 JavaScript regex tests passed. The issue 89 probe
passed all 139 profiles with execution enabled. It exercised standalone,
local, captured and aliased forms against `"abc_X-7"`, `""`, `"abc!"`,
`"abc\n"` and `"é"`. Only the first should match. SQLite also executed
the predicates directly in UTF-8, UTF-16le and UTF-16be.

The [inline probe](../../../../../../experiments/issue-104/probe-regex.mjs)
tested strict translation through all 47 programming languages including
19 additional edition profiles. Each JavaScript readback matched the
expected results on 404 cases including all ASCII characters alone and
at either edge, Unicode separators, emoji and combining text. All 66
profiles reported the unsupported literal on line 2. The 62 profiles
using regex call validation also identified the aliased `receiver.exec`
call on line 4. JavaScript and TypeScript bypass that validation.

The [prior audit](../../../99/pulls/102/regex-audit.md) links native Elixir
results for all five examples in nine forms. The fresh checks exercised
JavaScript readbacks and SQLite. [Rust test results](regex-readback.md#results)
include the typed readback and invalid subject checks. Native Swift 1.x remains unverified because
the required compiler was unavailable. The Swift 1 readback passed.
