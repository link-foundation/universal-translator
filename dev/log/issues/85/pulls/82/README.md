# Checking complete link documents

On December 25 the [review at 22:30 UTC](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077977517)
identified a repeated global definition in the inventory. [Issue 85](issue-85.json)
followed at 23:09. It asks for a passing inventory pair, a failing duplicate,
an investigation into grammar escapes and an automated document check. The
[comments](issue-85-comments.json) and [child list](issue-85-subs.json) were
empty. On December 26 at 14:49 the [follow-up](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8095766705)
added the issue to PR 82. The [upstream implementation](links-notation-520.json)
merged at 14:49:55.

## Which checks catch the error?

The parser accepts two named links with the same decoded ID. Graph resolution
rejects them because the two parents share one namespace. Test this with
`node --test js/tests/link-definitions.test.js`. The two records point to the
same relation handle and distinct language handles. Adding a colon on each
line makes resolution fail. The diagnostic names line 5, column 5 and points
back to line 3, column 5. Whole-document checking also catches collisions
across otherwise independent records in a shard. Each file starts fresh.

[Code search](related-code.txt) found the upstream implementation in several
bindings. The [checker guide](https://github.com/link-foundation/links-notation/blob/5b2c2af23ee8bb63426a4620b9eee3fb57de2de7/docs/checking-documents.md)
describes seven configurable rules. The optional checker uses the lossless
tree, which supplies both source locations that the old semantic walk lost.
The project applies it from the existing lint job, with the same policy
available locally through `node scripts/check-link-definitions.mjs`.

## What about the warnings?

The [baseline survey](survey.txt.gz) records every nonempty diagnostic count
by file on the 402 tracked documents. There were 7,017 percent matches,
112 grouping hints and 79 Base64 matches. The last two groups occur only in
historical case studies, where regrouping or changing GitHub IDs would
damage the records. Two percent matches are literal NASM tokens. The others
are part of the grammar interchange format.

The [codec](https://github.com/link-foundation/meta-language/blob/a79782093cae3b33606483ac9f3e1d05faf36de0/js/src/grammar-links.js#L57-L90)
escapes UTF-8 bytes outside the ASCII letters, digits, period, underscore and
hyphen. In the fixture, the greeting includes a space and Cyrillic letters.
Parsing and re-emitting the grammar preserves every byte. Replacing %20 with
a quoted space triggers an unescaped character error. Tests keep that
negative control and reject percent escapes in ordinary notation. See the
[policy and commands](../../../../../../docs/link-definitions.md) and
[verification results](checks.txt.gz).
