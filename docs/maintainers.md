# Development, releases and deployment

[Quick start](../README.md#quick-start) · [Programs](translation.md) · [API](api.md) · [Maintenance](maintainers.md)

## Features

- **Multi-runtime support**: Works with Bun, Node.js, and Deno
- **Universal testing**: Uses [test-anywhere](https://github.com/link-foundation/test-anywhere) for cross-runtime tests
- **Automated releases**: Changesets-based versioning with GitHub Actions
- **Optional Docker Hub publishing**: Docker images can be published after the matching npm version is visible
- **Universal app example**: React UI for the package API with GitHub Pages, Electron, and Capacitor build paths
- **Code quality**: ESLint + Prettier with pre-commit hooks
- **Package manager agnostic**: Works with bun, npm, yarn, pnpm, and deno
- **Broken link checks**: Automated link validation with [lychee](https://github.com/lycheeverse/lychee-action) and Web Archive fallback suggestions

## Design Choices

### Multi-Runtime Support

Use any of these runtimes for JavaScript tests.

- **Bun**: Uses native test support (`bun test`)
- **Node.js**: Alternative runtime, uses built-in test runner (`node --test`)
- **Deno**: Secure runtime with built-in TypeScript support (`deno test`)

The [test-anywhere](https://github.com/link-foundation/test-anywhere) framework provides a unified testing API that works identically across all runtimes.

### Universal App Example

`examples/universal-app` is a Vite React demo of the translator: pick any of
the programming or natural languages on both sides, paste a statement, a
function or a whole program, and read its translation (or the reason it does
not parse). The `web-e2e` job drives it in Chromium with
`examples/universal-app/e2e/translate.e2e.mjs`.

![Web demo](screenshots/web-demo.png)

The same static build is used by:

- GitHub Pages (`npm run example:web:build`)
- Electron desktop packaging (`npm run example:desktop:package`)
- Capacitor Android/iOS sync (`npm run example:mobile:sync`)

The example app has its own `package.json` and lockfile so developers can
opt into the frontend stack without adding React, Electron, or Capacitor to the
library package itself.

See [examples/universal-app/README.md](../examples/universal-app/README.md) for
local web, desktop, Android, and iOS testing instructions.

### Code Quality

- **ESLint**: Configured with recommended rules + Prettier integration
- **Prettier**: Consistent code formatting
- **Husky + lint-staged**: Pre-commit hooks ensure code quality
- **File size limit**: Files must stay under 1500 lines for maintainability (enforced via ESLint and CI)

### Release Workflow

The release workflow uses [Changesets](https://github.com/changesets/changesets) for version management:

1. **Creating a changeset**: Run `bun run changeset` to document changes
2. **PR validation**: CI checks for valid changeset in each PR
3. **Automated versioning**: Merging to `main` triggers version bump
4. **npm publishing**: Automated via OIDC trusted publishing (no tokens needed)
5. **Optional Docker Hub publishing**: When configured, waits for the exact npm version and tags the Docker image with that version
6. **GitHub releases**: Auto-created with formatted release notes

#### First release and trusted publisher

The npm package name is `@link-foundation/universal-translator`. The repository must match the
package's `repository.url`: `https://github.com/link-foundation/universal-translator`.
The existing `.github/workflows/release.yml` is the publishing workflow for both
automated and manual releases; both publishing jobs grant `id-token: write`
and install npm with trusted publishing support.

To bootstrap an unpublished package with the existing token fallback, configure
repository secret `NPM_TOKEN` with a granular token that can create and publish
this public package (including bypass 2FA permission). The workflow passes it as
`NODE_AUTH_TOKEN`. Merge this PR and allow the pending changesets to produce the
first version through the normal release process.

In the npm package settings, attach a GitHub Actions trusted publisher with:

| Field                | Value                  |
| -------------------- | ---------------------- |
| Organization or user | `link-foundation`      |
| Repository           | `universal-translator` |
| Workflow filename    | `release.yml`          |
| Environment          | Leave empty            |
| Permission           | Allow `npm publish`    |

Follow the [npm trusted publishing instructions](https://docs.npmjs.com/trusted-publishers/)
for account setup. After attaching the publisher, remove the bootstrap token and
verify that Release Preflight reports a successful package-specific OIDC exchange.
The preflight reports missing permissions on PRs and fails explicitly on `main`
until publishing is configured.

Verify the released artifact from a clean directory:

```bash
npm view @link-foundation/universal-translator version
npx --yes @link-foundation/universal-translator --version
```

The release workflow also installs the exact published version and tests its
library and CLI entry points. See [release verification](issue-2-release.md)
for the implementation checklist and remaining account-level setup.

#### Manual Releases

Two manual release modes are available via GitHub Actions:

- **Instant release**: Immediately bump version and publish
- **Changeset PR**: Create a PR with changeset for review

### CI/CD Pipeline

GitHub Actions runs on Ubuntu. A JavaScript-only test change selects Bun, a
Rust-only change selects Rust, and shared translator inputs select both
implementations and their dependent checks. Plain Markdown, archived case
study logs, and placeholder files skip automatic workflows. Files that tests
read as fixtures and release changesets have explicit exceptions.
For a mixed pull request, a docs-only follow-up skips validation when the
previous revision passed the same workflow against the same base.

Pushes to pull requests run the fast checks and the selected Bun suite.
Marking a pull request ready runs that revision's selected Rust, native
translation, container, example-app, and CodeQL checks and Bun coverage.
To repeat the full tier after a new commit, convert the pull request to a
draft and mark it ready again.
Node remains in CI for tools such as npm, publishing, and syntax checking.
The Node and Deno test commands and the local Safari experiment are still
available to contributors.

Use `gh workflow run release.yml --ref <branch> -f release_mode=checks`
to run the release quality gates without publishing. For prose changes,
`-f release_mode=docs` runs documentation validation, and
`gh workflow run links.yml --ref <branch>` checks links explicitly. The
example-app, security, and workflow-audit workflows also support manual runs.
The [issue #59 case study](case-studies/issue-59/README.md) lists the
inputs for each workflow and explains GitHub's automatic filter limits.

On main, the release workflow checks publish credentials before heavy release
work, versions the tested revision, and lets npm and Docker publishing proceed
once their prerequisites pass.

#### Reasonable Timeouts

Fast checks have 5–10 minute job backstops, Bun has 20 minutes, and publishing
has 65 minutes. Long steps have their own budget, and the pipeline gate reports
unexplained cancellations as failures. See [CI timeout budgets](CI-TIMEOUT-BUDGETS.md).

CI runs Bun with a 30-second per-test cap and keeps the separate suite budget.
Ready and main runs require at least 94% line coverage and 95% function
coverage across the JavaScript library and CLI. `npm run test:coverage`
includes a 91% branch floor for local runs.

See [BEST-PRACTICES.md](BEST-PRACTICES.md) for detailed explanations of each practice.

#### Robust Changeset Handling

The CI/CD pipeline is designed to handle concurrent PRs gracefully:

- **PR Validation**: Only validates changesets **added by the current PR**, not pre-existing ones from other merged PRs. This prevents false failures when multiple PRs merge before a release cycle completes.

- **Release-time Merging**: If multiple changesets exist when releasing, they are automatically merged into a single changeset with:
  - The highest version bump type (major > minor > patch)
  - All descriptions preserved in chronological order

This design decouples PR validation from the need to pull changes from the default branch, reducing conflicts and ensuring that even if CI/CD fails, all unpublished changesets will still get published when the error is resolved.

### Deploying the example app

The `example-app.yml` workflow publishes a downloadable web build on pull
requests and deploys the app to GitHub Pages on matching pushes to `main`.
After an automatic or instant release, the release workflow rebuilds the
site from its tag. The footer links to that exact release. Both deployment
paths verify the public entry point against the uploaded build and fail
the workflow if required delivery is skipped or verification fails.
See the [deployment investigation](../dev/log/issues/69/pulls/70/README.md).

For a new repository, open **Settings → Pages** and set **Source = GitHub
Actions**. When the site is missing or misconfigured, the main workflow
still uploads the web build and reports the setting to change in the
**Configure GitHub Pages** step. Re-run the failed jobs after updating it.

### Auto-regenerated preview screenshots

The same `example-app.yml` workflow contains a `preview-regen` job that boots
the built example app in a headless Chromium via
[`browser-commander`](https://www.npmjs.com/package/browser-commander) +
Playwright and writes fresh screenshots to
`docs/screenshots/example-app/example-app-{locale}-{theme}.png` on every
push to `main` (and on `workflow_dispatch`). Any drift is committed back to
`main` so README/site images never go stale between releases. Screenshot-only
pushes do not match this workflow's path filter, while a protected-branch
fallback PR remains eligible for its required checks. The job runs in the
official Playwright container with the browser already installed, avoiding CI
stalls from live Chromium downloads.

The same script is available locally:

```bash
npm install --prefix examples/universal-app
npm run example:web:preview-images
# Verbose probe of <html data-theme>, <html lang>, and PNG signatures:
PREVIEW_VERBOSE=1 npm run example:web:preview-images
```

The matrix defaults to `{en, ru} × {light, dark}`. The app follows the
browser language and color scheme until the user chooses an override.

### Broken Link Checker

The link checker workflow (`.github/workflows/links.yml`) validates all links in Markdown and HTML files:

1. **Detection**: Uses [lychee](https://github.com/lycheeverse/lychee-action) to scan all `*.md` and `*.html` files
2. **Web Archive fallback**: For any broken links found, automatically checks the [Wayback Machine](https://web.archive.org) for archived versions
3. **Actionable suggestions**: Reports one of three outcomes for each broken link:
   - **Archived**: Suggests the Web Archive URL as a replacement
   - **Not archived**: Clearly reports the link is unrecoverable
4. **Scheduled checks**: Runs weekly to catch links that break over time (even if no files changed)
5. **Issue creation**: On scheduled runs, creates a GitHub Issue with the full broken links report

Add regex patterns to `.lycheeignore` to exclude URLs from checks (e.g., local dev URLs, example.com, known rate-limited sites).

## Configuration

### Package Identity

`package.json` and `package-lock.json` use `@link-foundation/universal-translator`. The installed
command is `universal-translator`, provided by `bin/universal-translator.js`.
Release scripts derive the package name from `package.json` at runtime.

### Protected-Branch Release Pull Requests

If `main` requires pull requests and the `Pipeline Status` check, the release
and instant-release jobs can use their built-in `GITHUB_TOKEN` to open a release
PR. Enable **Allow GitHub Actions to create and approve pull requests** in
repository Actions settings. The helper verifies that the version commit is a
direct child of the validated workflow SHA and contains only package metadata
and consumed changesets. It then creates a successful `Pipeline Status` check
on that exact commit, linked to the validating run, waits for every required
check, and merges the PR only after they pass. The release jobs alone receive
`checks: write`. Set `RELEASE_METADATA_PATHS` to a comma-separated list of
additional exact metadata paths for other package layouts.

An optional `RELEASE_PR_TOKEN` secret keeps the existing dedicated-token path
and takes precedence when set. Give that actor Contents and Pull requests write
access and Checks read access. The manual changeset-PR and generated-preview
paths still require the dedicated token. A short-lived GitHub App installation
token can be wired to the same inputs instead of a PAT.

### Optional Docker Hub Publishing

Docker publishing is disabled by default. To enable it for a project that ships
a Docker image, add a `Dockerfile` and configure these GitHub Actions settings:

| Setting              | Type               | Description                                                                           |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------- |
| `DOCKERHUB_IMAGE`    | Variable           | Docker Hub image name, for example `namespace/image`. This enables Docker publishing. |
| `DOCKERHUB_USERNAME` | Variable           | Docker Hub username used by `docker/login-action`.                                    |
| `DOCKERHUB_TOKEN`    | Secret             | Docker Hub access token used for registry authentication.                             |
| `DOCKER_CONTEXT`     | Variable, optional | Docker build context. Defaults to `.`.                                                |
| `DOCKERFILE`         | Variable, optional | Dockerfile path. Defaults to `./Dockerfile`.                                          |

When enabled, the release workflow waits until the exact published npm version
is visible in the npm registry, then publishes Docker Hub tags for `latest` and
that same version. The Docker build also receives `NPM_PACKAGE_VERSION` as a
build argument so Dockerfiles can install the matching published package.

### ESLint Rules

Customize ESLint in `eslint.config.js`. Current configuration:

- ES Modules support
- Prettier integration
- No console restrictions (common in CLI tools)
- Strict equality enforcement
- Async/await best practices
- **Strict unused variables rule**: No exceptions - all unused variables, arguments, and caught errors must be removed (no `_` prefix exceptions)

### Prettier Options

Configured in `.prettierrc`:

- Single quotes
- Semicolons
- 2-space indentation
- 80-character line width
- ES5 trailing commas
- LF line endings

## Scripts Reference

| Script                               | Description                                           |
| ------------------------------------ | ----------------------------------------------------- |
| `bun test --timeout 30000`           | Run tests with Bun and a 30s per-test cap             |
| `npm test`                           | Run tests with Node.js and a 30s per-test cap         |
| `bun run lint`                       | Check code with ESLint                                |
| `bun run lint:fix`                   | Fix ESLint issues automatically                       |
| `bun run format`                     | Format code with Prettier                             |
| `bun run format:check`               | Check formatting without changing files               |
| `bun run check`                      | Run all checks (lint + format)                        |
| `npm run example:web:dev`            | Start the universal app Vite dev server               |
| `npm run example:web:build`          | Build the universal app static web bundle             |
| `npm run example:web:preview-images` | Regenerate preview screenshots via browser-commander  |
| `npm run example:desktop:package`    | Package the Electron desktop app locally              |
| `npm run example:mobile:sync`        | Build and sync the app bundle into Capacitor projects |
| `bun run changeset`                  | Create a new changeset                                |
