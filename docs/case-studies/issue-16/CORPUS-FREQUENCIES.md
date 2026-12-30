# Corpus frequencies for ambiguous readings

Both translators check whether each grammar can read the complete text.
Complete grammar readings and prose whose words are all recognized precede
partial readings. Syntax and vocabulary evidence rank readings of comparable
coverage. When code readings have equal evidence, the translator prefers the
language represented by more distinct tasks in the committed Rosetta Code
report. English remains the preference for a tied, fully parseable bare name
such as `c`, as requested in Issue 16.

The report covers 1,782 tasks and 32 code languages. For `c`, which is equally
readable by the competing code grammars, Julia (1,740) precedes Python (1,674)
and Java (1,635). The former fixed list placed Python and Java ahead of Julia.
The counts describe language representation in this Rosetta Code snapshot.
[Committed report](../issue-8/data/rosetta-code/coverage.json)

## English and Russian prose

The [generator](../../../experiments/issue-16-corpus-frequencies.mjs) counts
both directions of 36,385 English–Russian sentence pairs from the Helsinki-NLP
Tatoeba Challenge test release. It finds ambiguous single words in the
[shared vocabulary](../../../data/natural/vocabulary.lino) and pools forms
with the same set of concepts. It checks the complete set of readings used
by the translator. For example, «есть» also names a semantic prime, so the
two vocabulary concepts alone cannot supply its distribution. We exclude
pronouns, prepositions and conjunctions because they often occur in unrelated
parts of an aligned sentence. This also excludes mixed groups such as “yet”.

Each side is normalized to NFC, lowercased and split into runs of letters and
combining marks. For each ambiguous source group, any contiguous sequence
of target tokens matching a vocabulary gloss can support a reading. A
normalized source sentence counts once per group, even with repeated tokens
or duplicate translations. An alignment without a gloss gives no vote.
Conflicting glosses in one translation or across multiple translations
disqualify that source sentence. Every reading needs support from at least
two distinct source sentences so that a single example cannot establish a
reading. «Строка» and its inflections remain on the Zipf prior.

| Source forms                 | Concept counts          |
| ---------------------------- | ----------------------- |
| work                         | job 106, work 44        |
| beginning                    | begin 2, beginning 7    |
| спасибо, благодарю           | thank-you 33, thanks 32 |
| хорошо                       | okay 8, well 102        |
| мир, мира, миру, миром, мире | world 119, peace 10     |
| хранить                      | keep 3, store 2         |

These six groups cover eleven forms. Sentence-level co-occurrence can
associate words in different clauses and misses paraphrases or unlisted
inflections. Estimates based on five sentences for «хранить» and nine for
“beginning” are particularly uncertain. The counts measure this sample
only and do not resolve the meaning in context. The bilingual release
attributes sentence data to the original contributors.
[Pinned data release](https://github.com/Helsinki-NLP/Tatoeba-Challenge/tree/bd05f087e91e359a88594bd6d6c99a079e0ac621/data/release/test/v2023-09-26)
· [Corpus project](https://github.com/Helsinki-NLP/Tatoeba-Challenge/tree/bd05f087e91e359a88594bd6d6c99a079e0ac621)

Both `--candidates` and prose meta expose the observed proportions. The
probability calculation still multiplies frequency by how much meaning the
translation retains on the round trip. The alternate “peace” interpretation
has a frequency of `0.077519` and round-trip similarity of zero for the
standalone word. Phrases without observations for all available readings
continue to use dictionary order and a Zipf prior. Task counts rank language candidates. Separate [formal readings](FORMAL-READINGS.md)
measure grammatical meanings within JavaScript and Python. Neither sample
estimates the relative prevalence of code and prose.

To regenerate the aggregate, download the pinned `.txt.gz` listed in
[`corpus-frequencies.json`](../../../data/translation/corpus-frequencies.json)
and compare the output with the checked-in file. The generator verifies both
data-source digests and independently recounts the tasks in the Rosetta report.

```sh
node experiments/issue-16-corpus-frequencies.mjs /path/to/tatoeba-eng-rus.txt.gz --check
```

The generator reads the verified gzip payload line by line after decompression.
It also loads the current translator vocabulary, so write regenerated JSON
to a temporary file before replacing the checked-in aggregate.
The [generator tests](../../../js/tests/corpus-frequencies.test.js) cover
sentence deduplication, conflicting votes, phrase boundaries, sparse samples
and exclusions. The JavaScript and Rust ranking suites check candidate and
meta probabilities in both directions and the remaining Zipf case.

The first application build grouped the shared corpus reader with the main
translator. The natural-language bundle then imported that reader while the
main translator imported the natural-language bundle. The existing
dependency-graph test identified `translator -> translator-natural ->
translator` on Node, Bun, and Deno. Vite reported the same cycle on line 220 of
the [web build log](https://github.com/link-foundation/universal-translator/actions/runs/46059345768/job/140709534044).
The corpus reader now has a shared chunk with no imports from either bundle.
The dependency-graph test passes and Vite builds the web application without
the cycle warning.
