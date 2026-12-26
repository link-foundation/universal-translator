# Links Notation document checker

[Upstream source](https://github.com/link-foundation/links-notation/blob/5b2c2af23ee8bb63426a4620b9eee3fb57de2de7/js/src/CheckDocument.js)
from the merged [PR 520](https://github.com/link-foundation/links-notation/pull/520)
under the [Unlicense](LICENSE). The published 0.34.0 package provides the
lossless parser but lacks this optional checker. The only code change is
importing Parser from the package entry point. When upgrading to a release
with checkDocument, import it directly in scripts/link-policy.mjs and remove
this copy. No network access is needed to run the check.
