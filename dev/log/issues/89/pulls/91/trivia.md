# UT-16.2 concrete comment and layout audit

Run from the repository root.

```sh
node experiments/issue-89/trivia.mjs > /tmp/trivia.jsonl
node --test --test-concurrency=1 js/tests/{concrete-syntax,source-layout,layout}.test.js
```

The script enumerates the formal and query registries, explicit formal editions,
natural-language profiles (including named variants), and machine targets. Each
reader receives a Unicode comment and a short program with a binding and a
print, or a SQL query. The writer supplies each language's spelling for the
program and comment. Three layouts exercise LF, no final newline, and CRLF
with a trailing line containing a tab and a space.

Each JSON line names the profile and layout and lists the observed rules,
concepts and rules covering the marked comment. An assertion failure sets a
nonzero exit code. The checks compare every child with the corresponding UTF-8
byte slice, require contiguous coverage through EOF, bound all production spans,
and reconstruct both dictionary and sequence CST views. The marked comment must
be a single comment token inside a Comment production. The requested edition
must survive materialization.

| Registry | Profiles | Passing layouts | Distinct rule names | Distinct concepts |
| --- | ---: | ---: | ---: | ---: |
| Formal including scalar | 39 | 117 | 32 | 18 |
| Explicit editions | 19 | 57 | 14 | 14 |
| Natural | 73 | 219 | 1 | 3 |
| Query | 1 | 3 | 4 | 5 |
| Machine | 7 | 21 | 1 | 6 |
| Combined | 139 | 417 | 34 | 19 |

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
range when the grammar omitted that node. Across all three layouts, 156
comments used the item rule, 240 used source-lines and 21 used lexical-comment.

These are executed JavaScript observations for the sampled programs. Paired
source-layout regression tests exercise both implementations. Rust execution
is pending CI. The counts measure observed rule names in these cases. They
do not establish exhaustive grammar coverage, translation of every comment,
or formatting preservation after semantic edits.
