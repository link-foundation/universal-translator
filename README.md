# Universal Translator

Translate a program, function, statement or expression between languages. The JavaScript
and Rust engines read source into a shared typed representation and write it
in the target language. You can also describe a program in controlled English
or turn a question into a function.

[Open the web editor](https://link-foundation.github.io/universal-translator/)
and choose a language on each side. Paste code on the left to see the
translation on the right. Open **Docs** for installation and usage help.

## Quick Start

Install the npm package with Node.js 20 or later.

```sh
npm install @link-foundation/universal-translator
echo 'console.log("Hello");' | npx universal-translator translate javascript python -
```

You should see `print("Hello")`. The last argument can be a file path or
`-` for standard input. Run `npx universal-translator languages` to list targets.

To use the library in a JavaScript module, create a translator and pass
the source text followed by the two language IDs.

```js
import { createTranslator } from '@link-foundation/universal-translator';

const translator = createTranslator();
console.log(
  translator.translate('console.log("Hello");', 'javascript', 'python')
);
```

The [staged rules example](docs/api.md#rules-on-meta-nodes) requires indented
`rule` groups and the `parsed`, `generalized` and `adapted` stages. No npm
release through `0.33.0` supports them. The first planned release is `0.34.0`.

### Nix / NixOS

With Nix flakes and the `nix-command` feature enabled on Linux or macOS
(x86-64 or ARM64), run the JavaScript CLI directly or install it in your profile.

```sh
echo 'console.log("Hello");' | nix run github:link-foundation/universal-translator -- translate javascript python -
nix profile install github:link-foundation/universal-translator
universal-translator languages
```

For NixOS or Home Manager, add this input to your configuration flake.

```nix
inputs.translator.url = "github:link-foundation/universal-translator";
```

Bind `translator` in your flake's `outputs` arguments. In an inline NixOS
module with `pkgs` in scope, add the package as follows. For Home Manager,
use `home.packages` instead of `environment.systemPackages`.

```nix
environment.systemPackages = [
  translator.packages.${pkgs.stdenv.hostPlatform.system}.default
];
```

From a checkout, `nix build` creates `./result/bin/universal-translator`.
Nix fetches pinned inputs before the offline build. The executable includes
its Node.js runtime. Run `nix develop` for Git, Node.js 24, npm and the Rust
toolchain, then follow the checkout instructions below starting at `npm ci`.

### Manual installation and testing

For a source checkout, use Git, Node.js 24 and npm 10.9 or newer.

```sh
git clone https://github.com/link-foundation/universal-translator.git
cd universal-translator
npm ci
echo 'console.log("Hello");' | node bin/universal-translator.js translate javascript python -
node --test js/tests/lookup-questions.test.js
```

The example should print the same Python line and the focused tests should
pass. Run `npm test` for the JavaScript suite. If install scripts are disabled,
follow the [grammar setup](vendor/meta-language-grammar/README.md) first.

With Rust and Cargo installed, run the other engine from the same directory.

```sh
cargo run --locked -- translate javascript python examples/programs/factorial.js
cargo test --locked
```

### Testing without target toolchains

Routine CI builds the translators and checks translation and readback. To
use the same mode locally, set `UT_TRANSLATION_ONLY=1` before running
the suites. For example, run `UT_TRANSLATION_ONLY=1 cargo test --locked`.
A translation error still fails the check.

For a one-time run with target compilers, choose **Checks and release**
in Actions, select **Run workflow** and set **release_mode** to **native**.
To run the example app execution checks, select **execute_examples** in
**Example app**. Neither choice changes subsequent runs. See the
[verification notes](dev/log/issues/89/pulls/91/translation-only.md)
for the clean-container test and focused experiments.

## Guides

- [Programs and fragments](docs/translation.md) covers programming languages, assembly, bytecode, binary inputs and controlled natural languages.
- [Language profiles](docs/scalar-languages.md) describes Elixir, Crystal, Agda, Blood, Kova, Rattle and Hebrew.
- [Questions](docs/questions.md) explains how to generate functions and queries, discover missing context and check answers.
- [Library, CLI, HTTP and Docker](docs/api.md) covers live execution, partial translation, detection, rules, equivalence and decorators.
- [Web, desktop and mobile apps](examples/universal-app/README.md) explains local builds and testing.
- [Runnable examples](examples/translation/README.md) and [the common library](common-library/README.md) show how to execute translated code.

## Configuration

Set the language version, formatting, comments and identifiers with the
[translation options](docs/api.md#language-versions-comment-languages-and-the-meta-view).
For the HTTP server, set `PORT` or run `npx universal-translator serve --port 8080`.

To extend the translator, see [grammar workspaces](docs/grammar-workspace.md),
[concrete syntax](docs/concrete-syntax.md), [natural language definitions](docs/natural-definitions.md)
and [Unicode operations](docs/unicode-text.md).

## Contributing

Start with the [source layout](docs/source-layout.md), [link definitions](docs/link-definitions.md), [contribution guide](docs/CONTRIBUTING.md)
and [parity contract](docs/parity.md). The [maintainer guide](docs/maintainers.md)
covers scripts, CI, releases and deployment. See also [CI best practices](docs/BEST-PRACTICES.md). [Auto-regenerated preview screenshots](docs/maintainers.md#auto-regenerated-preview-screenshots)
can also be refreshed locally with `npm run example:web:preview-images`.

## License

[Unlicense](LICENSE) — public domain.
