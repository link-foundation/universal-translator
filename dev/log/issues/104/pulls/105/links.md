# Broken Link Checker on main

On 2027-01-01 at 13:12:24 UTC, [run 53142379710](https://github.com/link-foundation/universal-translator/actions/runs/53142379710)
reported 49 HTTP 403 responses across 48 distinct Rosetta Code revision URLs.
At 13:12:25 the MediaWiki API returned a Cloudflare challenge. The recheck
reported zero recoveries, 48 blocked URLs and zero other failures. The workflow
allowed only pull requests to defer this result. Its main branch status gate
therefore failed at 13:12:33. This was a separate workflow from publishing.

Only PRs may warn about an explicit challenge to a catalog-pinned URL.
Default-branch verification requires a live answer. The logged action asks
a Rosetta Code administrator to allow read-only GitHub Actions requests.
Once access is restored, dispatch Broken Link Checker to verify the pinned
pages and content digests. Unknown revisions, ordinary 403s, 404s,
unresolved retries and missing recheck outputs still fail.

An offline replay of the logged rows with a simulated API challenge reproduced
the 48 blocked URLs and zero recoveries. Adding one 404 left that failure intact.
The focused test command was
`bun test js/tests/{links-workflow,recheck-broken-links,check-web-archive}.test.js`.
Live access remains unverified.
