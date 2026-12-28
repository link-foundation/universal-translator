# UT-16.2 concrete comment and layout audit

Run from the repository root.

```sh
mkdir -p /tmp/ut91
node experiments/issue-89/trivia.mjs > /tmp/ut91/trivia.jsonl
node --test --test-concurrency=1 js/tests/{concrete-syntax,source-layout,layout}.test.js
```

The script enumerates the formal and query registries, explicit formal editions,
natural-language profiles (including named variants), and machine targets. Each
reader receives a Unicode comment and a short program with a binding and a
print, or a SQL query. The writer supplies each language's spelling for the
program and comment. Three layouts exercise LF, no final newline, and CRLF
with a trailing line containing a tab and a space. A fourth layout, `paired`,
puts two distinct Unicode comments around a binding or SQL query, uses CRLF
for the first line break and LF thereafter, and omits the final newline.
The fifth layout, `adjacent`, separates two comments by a whitespace-only
line. The `nested` and `declaration` layouts place two comments inside
and directly above a function respectively for each profile except SQL.
The eighth layout, `ownership`, separates a file header from the
function comment with a blank line in the JavaScript input. A third
comment precedes the print statement. All three markers are checked
in each writer's CRLF output. The ninth layout, `repeated`, uses ten
copies of the same Unicode comment. Two belong to the file and each
of two functions has two declaration comments and two body comments.
The SQL sample is a standalone query and uses only the five layouts
without a function.
CI runs the audit on the programs shard even if a program fails.

Each JSON line names the profile and layout and lists the observed rules,
concepts and rules covering the marked comment. An assertion failure sets a
nonzero exit code. The checks compare every child with the corresponding UTF-8
byte slice, require contiguous coverage through EOF, bound all production spans,
and reconstruct both dictionary and sequence CST views. Each occurrence
of a marker must have its own token at the original UTF-8 byte position
and a covering Comment production that excludes the other marked tokens.
The requested edition must survive materialization.

| Registry | Profiles | Passing layouts | Distinct rule names | Distinct concepts |
| --- | ---: | ---: | ---: | ---: |
| Formal including scalar | 39 | 351 | 36 | 18 |
| Explicit editions | 19 | 171 | 15 | 15 |
| Natural | 73 | 657 | 1 | 9 |
| Query | 1 | 5 | 4 | 5 |
| Machine | 7 | 63 | 1 | 8 |
| Combined | 139 | 1,247 | 37 | 19 |

## Observations and repairs

The initial CRLF probe reconstructed all 139 texts. All 19 explicit editions
recorded the base grammar ID in the retained CST. Both engines now keep the
requested edition in concrete Meta.

The 73 natural and seven machine readers exposed line productions for comments
but split their text into words and symbols. A single-line Comment origin now
groups the text into one token, leaving indentation and the line ending in
layout trivia. This uses the parsed origin so punctuation inside ordinary
expressions does not start a comment.

Pascal, Fortran, Ada, VB, Bash, MATLAB and Rocq retained the token without
a matching comment production. The new lexical-comment view supplies its byte
range when the grammar omitted that node. Across all layouts, 463
cases used the item rule, 724 used source-lines and 62 used lexical-comment.
Each case counts once per rule, including cases with multiple comments. In total
the audit checked 3,319 marked tokens.

The first nested probe found missing byte ranges in all 73 natural
and seven machine profiles. When the reader uses physical line numbers,
the JavaScript recorder now keeps the positions of nested statements as
well as the containing function. Rust already locates the statement
from the line. Both suites check nested markers against UTF-8 offsets.

The Agda writer also dropped comments inside functions. Both writers
now emit the remarks alongside their actions and both readers preserve
them. All 138 nested samples use writer output. The Agda checks cover LF
and CRLF, adjacent comments and repeated emission. File headers and comments on a function declaration
are also preserved. Multiline formatting is checked separately.

The first declaration run exposed a Python 2 UTF-8 encoding directive
attached to the first function. Emitting JavaScript then added it to
the documentation. Both understanding layers now keep the exact header
with the concrete source and omit it from semantic comments on Unicode
input. The paired source-layout tests cover the header with and without
a shebang, the position of the next comment, emission of a single
directive and retention of ordinary comments with similar text.

The file and declaration comments had distinct owners and correct byte
ranges in all 138 applicable profiles. Adding the statement comment
exposed eight ordering failures. Agda and all seven machine readers
placed the main statement comment before the function in the sequence
view even though its token came later. Both engines now use the first
available declaration comment to order functions that lack their own
ranges. This leaves the comment range on its owner and keeps adjacent
undocumented functions in order. The audit compares sequence order with
the actual token positions, including Fortran's main program before
its contained function. The paired tests add an undocumented sibling.
The fallback requires at least one positioned declaration comment.

The repeated layout checked 1,380 copies across 138 profiles. The audit
advances through the original bytes one occurrence at a time and compares
the ten token spans with the corresponding owner ranges. It serializes
the sequence as JSON, changes the first statement comment in the first
function (the fifth copy), emits the same language and reads it again.
All profiles retained nine unchanged copies and the new text appeared
once, on the selected statement. The paired regression tests use the
fifth token's byte offset to select the edit in a six-copy sample and
check that the retained CST still reconstructs the unedited input.
These checks cover comment ownership and content after editing. They
do not require the writer to reproduce the original formatting.

The adjacent layout exposed missing origins for the first of two natural
language notes. Both readers now keep grouped origins on the program.
NASM, GAS, ARM64, CIL and JVM treated the whitespace-only line as an
instruction. The machine readers now register physical line numbers before
filtering blank lines. Both source-layout test suites check that adding
whitespace between instructions leaves the AST unchanged. The formal
lexers also leave the carriage return in CRLF outside the comment token,
which the concrete syntax tests check in both engines.

These are executed JavaScript observations for the sampled programs. The
[Rust job on f3bcb3937](https://github.com/link-foundation/universal-translator/actions/runs/52233868170/job/161530772505)
passed `blank_lines_between_machine_instructions_preserve_meaning_and_bytes`,
`saved_comment_ranges_use_the_field_and_index` and the nested byte range
tests. The counts measure observed rule names in these cases. They
do not establish exhaustive grammar coverage, translation of every comment,
or formatting preservation after semantic edits.

### Lua long comments

A separate Lua probe rejected `--[[π]]` and treated the call after
`--[==[ π ]] ]=] tail ]==]` as part of a line comment. Both formal
lexers now match the opening bracket's number of equals signs. The
paired concrete syntax tests check the comment production's UTF-8
range, the following call and byte reconstruction, including CRLF
inside the comment. The focused JavaScript check passed with
`bun --smol test js/tests/concrete-syntax.test.js -t 'Lua long'`.
The same Rust job passed `lua_long_comments_end_at_the_matching_bracket_level`.
