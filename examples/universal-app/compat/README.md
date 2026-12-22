# Desktop dependency compatibility

The example app is developed and packaged with Node.js 24. electron-builder
and electron-winstaller used to install four deprecated packages, and every
`npm ci` of this app printed an `npm warn deprecated` line for each one:

| Deprecated package | Reached through                                         |
| ------------------ | ------------------------------------------------------- |
| `glob@7.2.3`       | electron-builder → app-builder-lib → `@electron/asar@3` |
| `inflight@1.0.6`   | the same `glob@7`                                       |
| `boolean@3.2.0`    | electron → `@electron/get` → `global-agent@3`           |
| `rimraf@2.6.3`     | electron-builder → electron-winstaller → `temp@0.9.4`   |

The scoped `overrides` in `../package.json` keep both packagers and remove
those chains. The same overrides are used by the
[JavaScript pipeline template](https://github.com/link-foundation/js-ai-driven-development-pipeline-template)
that this repository follows:

- `plist` 5.0.1 or later provides the patched property list parser. The compatibility probe exercises the synchronous XML API used by signing and mobile tools.
- `app-builder-lib` uses the patched semver 7.8 series.
- `global-agent` ^4 no longer depends on `boolean`.
- `@electron/asar` 4.3.1 is a released ESM implementation. app-builder-lib
  loads it through a dynamic import, and electron-winstaller loads it through
  `require()`, which Node.js 24 supports for ESM.
- `minimatch@>=7 <11` and `glob@>=9 <=14.0.1` are raised past the
  GHSA-g3hv-75wg-m249 and GHSA-3g3m-2fjr-6pw4 advisories.
- `temp` gets the local `temp-rimraf` adapter described below.
- `tar` ^8.0.5 is past the advisories that no release of tar 7 fixes, such as
  GHSA-7c32-79xj-j3jp (`tar@<8.0.2`) and GHSA-ffhw-4r4q-5cwv (`tar@<8.0.0`).
  See [tar 8](#tar-8).

`scripts/check-desktop-compat.mjs` runs the real consumers: app-builder-lib
packs an archive with packed and unpacked files, `@electron/asar` reads the
bytes back, app-builder-lib checks archive metadata, electron-winstaller is
imported, temp's asynchronous and synchronous cleanup run, app-builder-lib
unpacks a tar archive and the Capacitor CLI unpacks its Android template. The
Example app workflow runs it with `--throw-deprecation` before packaging the
app. Remove an override when its consumer adopts a maintained version itself.

## tar 8

`@capacitor/cli`, app-builder-lib and node-gyp ask for tar 7, and the Security
workflow fails on a high advisory. tar 8 is a new API with the same entry
point, so the override is checked against each call these packages make:

| Consumer                              | Call                                               | With tar 8                                   |
| ------------------------------------- | -------------------------------------------------- | -------------------------------------------- |
| `@capacitor/cli` `util/template.js`   | `extract({ file, cwd })`                           | Works: the same 94 entries as the system tar |
| `@capacitor/cli` `util/spm.js`        | `extract({ file, cwd })`                           | The same call                                |
| app-builder-lib `util/electronGet.js` | `extract({ file, cwd, strip: 1 })`                 | Works: bytes and file modes are kept         |
| app-builder-lib `targets/archive.js`  | `create({ file, portable, cwd, prefix }, ['.'])`   | Works: the system tar reads the archive      |
| node-gyp `lib/install.js`, a tarball  | `extract({ file, strip: 1, filter, onwarn, cwd })` | Works: `strip` and the filter apply          |
| node-gyp `lib/install.js`, a download | `pipeline(response, tar.extract({ cwd, ... }))`    | Fails: `extract needs input or file`         |

The last call is the one that does not work: tar 7 returned a Node.js stream
for `extract()` without a file, and tar 8 takes the stream as `input`.
node-gyp makes it when it downloads the headers of Electron to compile a
native module, which `@electron/rebuild` asks for only when a production
dependency of the app has one. This app has none, and the Example app workflow
packages it with the rebuild step on. An app that adds a native module needs a
node-gyp release that asks for tar 8.

`experiments/issue-25-tar-8-consumers.mjs` prints the result of each call.

## Native cleanup adapter

Only `temp` 0.9.4 receives the `temp-rimraf` adapter. Its four cleanup calls
pass literal paths, use callback or synchronous removal and set
`maxBusyTries: 6`. The adapter maps these calls to Node's `fs.rm` and
`fs.rmSync`, with recursive removal, success on a missing path and bounded
retries on busy files.

This is a narrow adapter, not a general rimraf replacement. Glob patterns and
other rimraf options are not supported: unknown options and invalid retry
counts throw a `TypeError` before anything is deleted.
`js/tests/temp-cleanup.test.js` covers both APIs, bracket characters in
literal paths, missing paths and removing a symlink without its target.

## Checks

From the repository root, after `npm ci --prefix examples/universal-app`:

```bash
node --pending-deprecation --throw-deprecation scripts/check-desktop-compat.mjs
node --test js/tests/temp-cleanup.test.js js/tests/deprecated-packages.test.js
```

`js/tests/deprecated-packages.test.js` fails when any committed npm lockfile
contains a deprecated package; there is no allowlist. The Security workflow
also asks the npm registry about every locked version, because a package can
be deprecated after the lockfile was written.

Sources: [ASAR releases](https://github.com/electron/asar/releases),
[temp cleanup implementation](https://github.com/bruce/node-temp/blob/master/lib/temp.js),
[Node.js `fs.rm`](https://nodejs.org/docs/latest-v24.x/api/fs.html#fsrmpath-options-callback).
