# Language profiles and picker ordering

On 23 December the [request](issue-76.json) named Elixir and Crystal. The [comment](issue-76-comments.json), updated on 25 December, added Hebrew, Rattle, Agda and alphabetical order within each language group.

Registration alone would have left new choices without readers or writers. Elixir uses modules and block or one-line functions. Crystal accepts annotations on Ruby-like definitions. Rattle shares Rust forms. Agda uses equations and application by juxtaposition. We chose a shared scalar grammar with profile-specific syntax, type and output handling. Both engines consume and produce typed Meta. Hebrew uses a controlled lexicon and a smaller minimal vocabulary. An explicit complement in the Hebrew assignment form disambiguates it from value expressions. Quoted text keeps the original script. See the [language matrix, primary sources, examples and supported subset](../../../../../../docs/scalar-languages.md).

The app was exposing registration order. Sort formal, intermediate and natural entries separately using their displayed names. Preserve group boundaries, selection IDs and version order. Programs that look like several languages can use an explicit input language.

[Verification](verification.txt.gz) includes independent inputs, native-language round trips, vocabulary and capability checks, detection probes, picker checks and version checks. Adding two controlled profiles changed the set used to recreate old Rosetta digests. Pin the original controlled inputs, continue validating all previously required languages, and expose new inventory gaps without adding Rosetta tasks or claiming extra coverage.
