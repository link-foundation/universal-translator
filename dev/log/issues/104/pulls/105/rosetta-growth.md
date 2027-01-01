# Two growth models

The [growth contracts](../../../../../../examples/rosetta/integer-search/graphics.md#brownian-growth-and-a-sunflower)
exercise a [Brownian tree](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Brownian-tree/00-TASK.txt)
and a [sunflower](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Sunflower-fractal/00-TASK.txt).
The public mirror supplies descriptions and the catalog pins the revisions.
The sunflower draft leaves the parameters open. This implementation uses an
equal-area spiral and the golden angle. The tree oracle uses a set to check
the two packed bitmap solutions. Rendering the Python streams produced 32
tree cells and 500 sunflower seeds. The inventory now has 1,234 files for
1,794 pages, with 560 pages absent.

Run `bun --smol experiments/issue-104/probe-modular.mjs 4764 12019`.
The [log](rosetta-growth.log.gz) includes two successful fixture regeneration
checks, four focused tests, 262 independent profile inputs translated to
JavaScript, readbacks through those profiles and 24 directed comparisons
among JavaScript, Python, Rust and Go. Native checks covered JavaScript,
Python, SQLite, WebAssembly and JVM classes. The Rust engine and other native
targets remain unverified by this probe.
