# Nine additional Rosetta Code contracts

The [numeric examples](../../../../../../examples/rosetta/integer-search/README.md#empirical-distributions-and-probabilities)
and [raster and geometry examples](../../../../../../examples/rosetta/integer-search/graphics.md#random-pixels-solid-subtraction-and-classification)
bring the local inventory to 1,229 contract files for 1,794 pinned pages.
Another 565 pages lack files. Counts describe file presence only.

The following public task descriptions informed the examples. The pinned
catalog supplies the page IDs. The mirror may differ from the pinned revisions.

- 6826 [Death Star](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Death-Star/00-TASK.txt)
- 9288 [Entropy](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Entropy/00-TASK.txt)
- 9530 [Benfords law](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Benfords-law/00-TASK.txt)
- 11219 [Perceptron](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Perceptron/00-TASK.txt)
- 12987 [Pseudorandom number generator image](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Pseudorandom-number-generator-image/00-TASK.txt)
- 13383 [P Adic numbers basic](https://github.com/acmeism/RosettaCodeData/blob/main/Task/P-Adic-numbers-basic/00-TASK.txt)
- 13801 [Horse racing](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Horse-racing/00-TASK.txt)
- 14047 [Worthwhile task shaving](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Worthwhile-task-shaving/00-TASK.txt)
- 14069 [Divide a rectangle into a number of unequal triangles](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Divide-a-rectangle-into-a-number-of-unequal-triangles/00-TASK.txt)

Run `bun --smol experiments/issue-104/probe-modular.mjs 6826 9288 9530 11219 12987 13383 13801 14047 14069`.
The [verification log](rosetta-numeric.log.gz) includes fixture regeneration
checks, eleven focused tests and the probe. The JavaScript engine translated
1,179 independent page and profile combinations into JavaScript for behavior
checks. The reverse checks translated JavaScript through each profile and
back. Direct ontology comparisons passed for all 108 combinations of page
and directed pair among JavaScript, Python, Rust and Go.

Native execution covered JavaScript, Python, SQLite, WebAssembly and JVM
classes. These checks leave the Rust engine and other native targets unverified.
