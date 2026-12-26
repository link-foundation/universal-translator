# Typed Rosetta priority fixtures

Of 567 priority drafts in the pinned controlled recipe file, 401 now have additional Java, Java 1.4, C# and C# 5 source inputs. Seventeen of these have an independent Main.class fixture. That leaves 166 missing pages per text profile and 550 missing class files in that group. Drafts remain drafts. The full inventory still requires every source and both binary formats.

The fixture compiler reads the independent Python recipe extracted with CPython ast. It propagates argument and return types through calls to a fixed point, then expands expressions, declarations, array operations and control flow using the target grammar. The SHA-256 manifest binds a reviewed set of pages to their Python sources, recipes, generated inputs and optional JVM class bytes. The compiler never reads the reference JavaScript or an engine translation. Runtime helper definitions are shared with the existing independent language fixtures.

I screened the initial numeric candidate programs for 32-bit arithmetic overflow using a separate instrumented Java build with checked addition, subtraction and multiplication. Cases with unverified arithmetic or execution, unsupported operations, unresolved types or failed compilation were left out. The retained pages have no random replay requirements. This check only covers the pinned runs.

For all 401 pages I compared native output against the contract using JDK 25 with javac --release 8 and Roslyn with C# 5 syntax. The C# harness compiled each program under a separate namespace and invoked the entry point. The JVM harness used one class loader per task and private static methods for the class file fixtures. Java 1.4 inputs use the older helper spellings. They ran under a current JVM. I did not test a historical Java 1.4 runtime. For the additional 84 pages, the runner also set up arguments, standard input and temporary files and checked filesystem expectations as applicable. For each retained input the JavaScript engine's ontology check and execution of the translation to JavaScript passed. I did not run the Rust engine locally.

Run a single-page audit from the repository root with the following command.

```sh
node experiments/issue-89/typed-recipes.mjs 11503
```

Omit the ID to audit the entire typed manifest. Set UT_RUST to a built Rust translator to select that engine. Add --native to exercise the native runners. Add --classes-only --javac to regenerate and compare the class bytes with the same compiler version. The retained JVM inputs use javac --release 8 -g:none -proc:none. Common bytecode gaps include dynamic array lengths, constant pool interface calls and unsupported control flow. The fixture verifier treats a changed manifest entry or translation failure as an error.
