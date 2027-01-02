# Wire meshes and a trajectory

The [three graphics contracts](../../../../../../examples/rosetta/integer-search/graphics.md#twisted-surfaces-and-the-lorenz-attractor)
cover the [Möbius strip](https://github.com/acmeism/RosettaCodeData/blob/main/Task/M-bius-strip/00-TASK.txt),
[Lorenz attractor](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Lorenz-attractor/00-TASK.txt)
and [Klein bottle](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Klein-bottle/00-TASK.txt).
The linked mirror provides task descriptions. The catalog pins the page IDs and
revisions independently of that mirror. These drafts bring the local inventory
to 1,232 files, with 562 of the 1,794 pages still absent.

Run `bun --smol experiments/issue-104/probe-modular.mjs 21853 22078 22132`.
The [log](rosetta-mesh.log.gz) includes three successful regeneration checks,
five focused tests, 393 independent profile inputs translated to JavaScript,
the corresponding readbacks from JavaScript and 36 directed comparisons among
JavaScript, Python, Rust and Go. Native checks covered JavaScript, Python,
SQLite, WebAssembly and JVM classes. This leaves the Rust engine and other
native targets unverified. Passing the Python output through the SVG renderer
produced 22 polylines for the strip, one for the trajectory and 26 for the bottle.
