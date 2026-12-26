# Installation and use on the main site

The 23 December report and its 09:19 follow-up asked for a last Docs tab, a short README, detailed feature documentation and a manual installation and test path. See the [request](issue-75.json) and [follow-up](issue-75-comments.json).

The landing editor had no install entry point. The root guide mixed first use with release and integration instructions. A README link alone would have sent people away from the editor before they could try it. We chose the existing localized React tab mechanism, with a copyable checkout, dependency installation, standalone test, CLI example and development server commands. The tab also links to the target pages and reference guides. The [README](../../../../../../README.md) starts with a package example and the expected Python text, then covers a manual checkout, grammar setup and Rust. Longer CLI, HTTP, Docker, translation and maintainer material lives in linked guides.

The workflow uses [npm ci](https://docs.npmjs.com/cli/commands/npm-ci) for lockfile installations and [node --test](https://nodejs.org/api/test.html) for a focused check. See [verification](verification.txt.gz), the [Docs screenshot](../../../../../../docs/screenshots/issue-81/docs.png) and the navigation assertions in examples/universal-app/e2e/responsive.e2e.mjs. The same Docs tab is reachable from a locked target.
