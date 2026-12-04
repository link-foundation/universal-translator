# Meta Language dependency

`SOURCE.json` pins the exact upstream commit and both original and patched
SHA-256 digests of the grammar, concrete syntax and program translation modules.
The Rust engine uses the published `meta-language` crate. The compatible
JavaScript grammar APIs are still absent from npm `meta-language@0.46.0`;
[upstream issue 230](https://github.com/link-foundation/meta-language/issues/230)
tracks publication.

Only this lock, compatibility patches, and the license are committed here.
`src/` is generated and ignored. `npm ci` materializes it during installation;
`npm pack` materializes it before packing, so the published artifact includes
all runtime files and works offline, including with install scripts disabled.
For a checkout installed with `--ignore-scripts`, run:

```sh
node scripts/update-meta-grammar.mjs
node scripts/update-meta-grammar.mjs --check
```

The first command downloads only missing or modified files at the pinned commit,
checks original digests, applies `patches.mjs`, checks patched digests, and writes
each file atomically. The second verifies without network access. `--trace`
prints each requested file. Browser builds run after this preparation.

To update the dependency, run `node scripts/update-meta-grammar.mjs FULL_COMMIT_SHA`
with a reviewed full upstream commit. This explicit mode downloads the existing
dependency closure, applies the compatibility patches, and records the new pin
and both digests. Review the lock and patches together, including any new
imports, and run the grammar, concrete syntax, portable program,
package-artifact and browser checks. Normal installation never changes pins.
