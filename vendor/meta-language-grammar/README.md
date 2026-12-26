# Meta Language dependency

`SOURCE.json` pins the exact upstream commit and both original and patched
SHA-256 digests of the grammar, concrete syntax and program translation modules.
The Rust engine uses the published `meta-language` crate. The compatible
JavaScript grammar APIs are still absent from npm `meta-language@0.46.0`;
[upstream issue 230](https://github.com/link-foundation/meta-language/issues/230)
tracks publication.

Only this lock, compatibility patches, their local helpers, and the license are committed here.
`src/` is generated and ignored. `npm ci` materializes it during installation;
`npm pack` materializes it before packing, so the published artifact includes
all runtime files and works offline, including with install scripts disabled.
CI restores the latest compatible grammar cache when the exact manifest
is absent. It checks every file against the current manifest and replaces
only changed or missing files. Bump the cache prefix if removing files.
After repeated network failures, HTTP 5xx responses or a bare HTTP 403
from the public raw file host, the installer tries the same commit and
path on jsDelivr. It verifies the upstream and patched digests before
replacing any file. Explicit revision updates, HTTP 403 with Retry-After,
other HTTP 4xx responses and checksum mismatches never trigger a mirror download.
Use `node scripts/update-meta-grammar.mjs --trace` for download diagnostics.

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

The Tree-sitter pattern patch uses `simple-case-folding.js` and the compact,
licensed `data/unicode-simple-folding.json` table. Its Unicode 16 version matches
`regex-syntax 0.8.12` in `Cargo.lock`. The reproducible generator and comparison
with the complete Rust reference table are documented in the
[Unicode case-folding investigation](../../docs/case-studies/issue-57/unicode-case-folding.md).
