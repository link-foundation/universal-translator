# Run your first Hello world example

[Hello world/Newbie](https://rosettacode.org/wiki/Special:PermanentLink/417360) asks how to run the [Hello world/Text](https://rosettacode.org/wiki/Special:PermanentLink/420471) example. The steps below work with every source language in this checkout, including controlled prose. The translator reads the selected source, checks the meaning of its JavaScript translation and runs that translation with Node. The native steps below run the original source directly.

## Set up the translator

Use an ordinary terminal and a plain-text editor that saves UTF-8. No IDE is required. Install [Git](https://git-scm.com/downloads) and [Node.js 24](https://nodejs.org/en/download) with npm. After installing, open a new terminal. Check that `node --version` starts with `v24` and that `npm --version` is 10.9 or newer.

If you have a checkout already, open a terminal in its top directory and run `npm ci`. Otherwise run these commands in order.

```sh
git clone https://github.com/link-foundation/universal-translator.git
cd universal-translator
npm ci
```

## Pick a language and run it

List the accepted IDs. Choose one and replace `python` in both commands that follow. For example, use `hebrew`, `rattle`, `java@1.4` or `english-ace`. The first command for your language shows its actual source. The second runs the example.

```sh
node examples/rosetta/hello-world.mjs --list
node examples/rosetta/hello-world.mjs python --source
node examples/rosetta/hello-world.mjs python
```

Look at the line printed in the terminal just above the next prompt. Capitalization and punctuation matter.

```text
Hello world!
```

The two binary IDs, `wasm` and `jvm-class`, work the same way. Redirect their source bytes to a file instead of displaying them in the terminal. To read assembly text use `wat` or `jvm`.

```sh
node examples/rosetta/hello-world.mjs wasm --source > hello.wasm
node examples/rosetta/hello-world.mjs wasm
```

## Try the original program with a native toolchain

For JavaScript use the Node installation above. To try Python, install [Python 3](https://www.python.org/downloads/) and check `python3 --version` (on Windows use `py -3`). For Java, install a [JDK](https://jdk.java.net/) and check that both `javac -version` and `java -version` work. Each example writes the same greeting to the terminal. Run these in a scratch checkout so that the sample filenames are free.

```sh
node examples/rosetta/hello-world.mjs javascript --source > hello.js
node hello.js
node examples/rosetta/hello-world.mjs python --source > hello.py
python3 hello.py
node examples/rosetta/hello-world.mjs java --source > Main.java
javac Main.java
java Main
```

Open the file in your editor, change the greeting, save it and run the interpreter again. For Java repeat the compilation step first. The lesson command always uses the original example in the repository.

For other native compilers see the [toolchain list](../../scripts/install-native-tools.sh), [proof assistants](../../scripts/install-provers.sh), [scalar languages](../../docs/scalar-languages.md) and [native runners](../programs/verify-native.mjs). The runner setup scripts configure CI machines. The translation exercise above requires only Node and the checkout.
