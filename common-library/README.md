# Common library

The issue describes a "common library" route for translation. Each
language gets a small library with the same operations. A program is
translated to the meta language, its print statements are replaced by
calls to the library, and then translation into another language that has
the same library is nearly line for line.

The library smooths over standard-library differences. Every implementation
has these four output operations, with names spelled by each language's
convention.

| Operation               | Effect                       |
| ----------------------- | ---------------------------- |
| `printLine(text)`       | write the text and a newline |
| `writeText(text)`       | write the text               |
| `writeInteger(integer)` | write the integer in decimal |
| `endLine()`             | write a newline              |

For a real number, the translator formats the value as text in the target
language and passes it to `writeText`. The reader recovers a numeric print
when it recognizes the conversion. The two real-number examples exercise
this path for function results and array elements.

Translate with the library like this:

```sh
node bin/universal-translator.js translate javascript python examples/programs/fizz-buzz.js --common-library
```

`examples/programs/verify-native.mjs --common-library` runs every
translation next to its language's library and compares the output with
the original. Reading calls to the output operations recovers plain print
statements.

## Maps, stacks, and queues

The [collection registry](../data/collection-targets.json) lists the profiles
with native adapters. Each entry records how to link and type the calls.
JavaScript ES5 uses the CommonJS library. Lean stores rows in an IO reference.
Rocq sequences collection actions in the extracted OCaml host. Blood, Crystal,
Elixir, Kova and Rattle embed [helper definitions](../data/runtime/runtime-operations.json).
Both readers verify each embedded definition before recognizing its calls.
Kova 0.3.1 attaches operations to the first collection argument. Read-only
methods use `.` and mutations use `->`. The readers also recognize the
complete helper library emitted by earlier versions with positional arguments.
The table lists the portable operation names in `CollectionCall` nodes.

| Collection | Operations and arguments                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Map        | `map-create()`, `map-set(map, key, value)`, `map-get(map, key)`, `map-has(map, key)`, `map-keys(map)`, `map-size(map)` |
| Stack      | `stack-create()`, `stack-push(stack, value)`, `stack-pop(stack)`, `stack-peek(stack)`, `stack-size(stack)`             |
| Queue      | `queue-create()`, `queue-enqueue(queue, value)`, `queue-dequeue(queue)`, `queue-peek(queue)`, `queue-size(queue)`      |

Map keys are text. Setting an existing key replaces its value. `map-keys`
returns a snapshot of the keys in ascending Unicode code point order.
Stacks remove the newest entry and queues remove the oldest entry.
Peeking leaves the entry in place. Looking up a missing key or reading an
empty stack or queue raises a native error. Use one portable scalar sort
per collection when translating to a statically typed language.

Java, C#, Groovy and Scala qualify calls with `CommonLibrary.`. Go and Kotlin link functions
with a `ut` prefix. On targets marked `typed` in the registry, integer reads use the
base operation name, while other scalar reads include the result type
(e.g. `utStackPopText` or `map_get_boolean`). Other profiles identify
calls by the common library import. The writer adds the import where needed. The
`commonLibrary` option also routes output through the common library.
TypeScript uses `common-library.ts` and `common-library.mjs` with the
declarations in `common-library.d.mts`. TypeScript callers can supply an
element type when creating a collection, as in `mapCreate<number>()`.

See the [collection examples](../examples/programs/collections/README.md)
for executable translations and expected output.

## Reading and writing a text file

`read-file(path)` returns one string containing all the UTF-8 text, including
NUL, carriage returns and trailing line feeds. The [whole-file example](../examples/rosetta/5191.json)
uses valid UTF-8. Use the byte operations below for arbitrary binary data.
The operation allocates storage for the file and does not require memory
mapping. Use a stream instead when the file may exceed available memory.

The linked libraries use the following bindings for all four operations.
The shared operation registry marks them with the same `stream` flag as
character, line and byte input. Replace `ReadFile` in the C# example with
`ReadFileLines`, `WriteFile` or `AppendFile` for the other three operations.
Use the same naming convention in each language.

| Target           | Whole file                                                          | One Unicode scalar                                                        |
| ---------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| C#               | `global::UniversalTranslator.CommonLibrary.FileText.ReadFile(path)` | `global::UniversalTranslator.CommonLibrary.StandardInput.ReadCharacter()` |
| Visual Basic     | `CommonLibrary.ReadFile(path)`                                      | `CommonLibrary.ReadCharacter()`                                           |
| Scala and Groovy | `CommonLibrary.readFile(path)`                                      | `CommonLibrary.readCharacter()`                                           |
| Kotlin and Swift | `utReadFile(path)`                                                  | `utReadCharacter()`                                                       |

Ada uses `Common_Library.Read_File`, `Read_File_Lines`, `Write_File` and
`Append_File`. The library owns the `Text_Array` type for line sequences.
`Common_Library.Read_Character` and `Read_Line` share a buffered input
stream. A scalar read consumes one UTF-8 sequence and returns an empty
string at EOF. The Ada writer uses `GNAT.IO.Put` to preserve an unterminated
final fragment when copying characters.

Pascal reads one UTF-8 scalar with `ReadCharacter()` and the rest of the
line with `ReadLine()`. Both call `FileRead` on standard input. A scalar
read returns an empty string at EOF and preserves CR, LF and NUL.
`ReadFile`, `WriteFile` and `AppendFile` use byte streams without newline
or BOM conversion. `ReadFileLines` splits on LF and strips a preceding CR.
Its array elements use `UTF8String` so lines can exceed 255 bytes.
Process arguments come from `ArgV` so long arguments and empty strings survive.
On Unix, the path operations use `BaseUnix` and libc `realpath`. Directory
entries are sorted by UTF-8 bytes and exclude `.` and `..`. Truncation checks
that the open descriptor is a regular file and only shrinks it.

Dart reads UTF-8 characters and lines from the same byte stream and preserves
the initial byte order mark. The generated `main` registers its `List<String>`
before reading arguments. `processArguments(true)` includes the script path.
Directory entries sort by Unicode scalar value. `tryTruncateFile` checks the
file type before opening the path in append mode and only shrinks a file.
This assumes another process does not replace the path during the operation.

Julia reads UTF-8 characters and lines from the same standard input stream.
`read_file` and `read_file_lines` reject invalid UTF-8. `process_arguments(true)`
includes `PROGRAM_FILE` before the user arguments. `rename_path` preserves
rename errors across filesystems and `try_truncate_file` checks the open
descriptor before shrinking a regular file. Byte reads return integer arrays.

Nim shares one UTF-8 input stream between `readCharacter` and `readLine`.
`utReadFile` and `utWriteFile` avoid the built-in Nim names. `readFileLines`
splits on LF and strips a preceding CR. `appendFile` writes bytes unchanged.
`processArguments(false)` skips the executable name. On POSIX, `realPath`
follows links, `removeDirectory` only removes an empty directory, and
`tryTruncateFile` checks the open descriptor before shrinking a regular file.

D shares the standard input buffer between `readCharacter` and `readLine`.
Its `readFile`, `readFileLines`, `writeFile` and `appendFile` use UTF-8 bytes.
`processArguments(false)` skips the executable name. The D implementation
uses POSIX `realpath` and `ftruncate` for canonical paths and shrinking files.

Go and PHP use `utReadFile` (PHP has a built-in `readfile`). C, C++ and Perl
use `read_file`, Java uses `CommonLibrary.readFile` and ES5 calls
`utCommon.readFile`. C represents U+0000 internally with a byte unavailable
in UTF-8. Use `print_line` or `write_text` to restore NUL on output.

The [write example](../examples/rosetta/10848.json) uses `write-file(path, text)`
to create or truncate a UTF-8 file. The operation adds no line separator or
byte order mark. Call `utWriteFile` in Go, `writeFile` in PHP, `write_file`
in C, C++ and Perl, `CommonLibrary.writeFile` in Java or `utCommon.writeFile`
in ES5. The ontology checks whole-file reads and writes (`file-io`)
separately from loading an array of lines (`file-lines`).

Use `append-file(path, text)` to open a file in append mode, creating it
if absent. It writes UTF-8 with no extra separator. Call `appendFile` in
JavaScript, TypeScript and PHP, `utAppendFile` in Go, `CommonLibrary.appendFile`
in Java, `utCommon.appendFile` in ES5 and `append_file` in C, C++, Ruby, Perl,
Fortran, Python and Rust. Lua uses `common_library.append_file`. SQLite
stream queries use `ut_append_file(path, text)` from the path extension.
Use `ut_write_file` to replace the file. In a helper that edits the file,
`ut_read_file(path)` reads the entire UTF-8 text including line endings
and embedded NULs. A failed read stops the query before the write. Use
`ut_read_file_lines` for an array of lines. The separate `file-append` capability requires native append behavior. See the
[record example](../examples/rosetta/priority.md#appending-a-record),
[Linux append semantics](https://man7.org/linux/man-pages/man2/open.2.html)
and [Rust's advice about short writes](https://doc.rust-lang.org/std/fs/struct.OpenOptions.html#method.append).

Read a UTF-8 file as a sequence of strings with `utReadFileLines(path)` in
Go, `read_file_lines(path)` in C, C++ and Perl, `readFileLines(path)` in PHP,
`CommonLibrary.readFileLines(path)` in Java or `utCommon.readFileLines(path)`
in ES5. In C, `ut_file_length(lines)` reports the number of strings in a
managed `ut_file_lines` buffer. Each LF
ends one line. Remove the CR of a CRLF pair, keep a bare final CR and
preserve blank lines. An empty file yields no lines and a final LF adds
no extra line.

## Appending to a local array

For data-dependent additions to a local integer, text or real array,
C# uses `global::UniversalTranslator.CommonLibrary.Arrays.AppendValue`,
Visual Basic uses `CommonLibrary.AppendValue`, Kotlin uses `utAppendValue`
and Scala, Groovy, Java 1.4 and Java 5 use `CommonLibrary.appendValue`.
The Java overloads use `System.arraycopy` because these editions predate
`java.util.Arrays.copyOf`. Each call returns
a fresh array or list with one more element. Its length is available
immediately. A series of single additions copies a quadratic number of
elements. The translators preallocate storage for supported fixed counts.
They recognize the dynamic operation only when the caller assigns the
result back to the same unaliased local.

D appends a single element with `values ~= [item]`. It can reuse the backing
storage or move it. Both engines require an owned local for this operation
because a second slice would keep its old length.

## Filesystem operations

Use camel case in JavaScript (including ES5), TypeScript and Java
(`CommonLibrary.fileSize`). Python 3, Rust, C, C++, Ruby and Perl use
snake case. Go and PHP prefix names with `ut` as in `utFileSize`.
Swift and Kotlin use the same prefix. Scala and Groovy use
`CommonLibrary.fileSize`, Visual Basic uses `CommonLibrary.FileSize` and
C# uses `global::UniversalTranslator.CommonLibrary.FileSystem.FileSize`.
C# and Kotlin check that the size fits the target's signed 32-bit integer.
The shared I/O declarations mark these operations with `filesystem`.

Ada uses qualified calls such as `Common_Library.File_Size`. GNAT reads
directory entries as UTF-8 bytes and sorts them before returning a text array.
Shortening a file calls POSIX `truncate` on 64-bit Linux.

Fortran imports the snake case names with `use common_library`. Link
the optional filesystem submodule for path operations. It copies sorted
directory entries into `ut_key` strings and rejects embedded NUL in paths.
From `common-library/` on a POSIX host, run

```sh
cc -std=c11 -c fortran_filesystem.c -o paths.o
gfortran -std=f2018 common_library.f90 fortran_filesystem.f90 program.f90 paths.o
```

OpenGML uses the C filesystem operations through `ut_gml_system.so`.
The adapter checks the byte count before using a path received through
the FFI and returns sorted directory entries individually. Appends use
`file_text_open_append` directly, preserving embedded NUL in the text.

Lua uses `common_library.file_size` and the other snake case names. Path
operations load `ut_filesystem.so` on first use. The extension requires
POSIX and headers matching the Lua interpreter. From `common-library/`
on Linux, build for Lua 5.4 with

```sh
cc -std=c11 -shared -fPIC -I/usr/include/lua5.4 ut_filesystem.c -o ut_filesystem.so
```

Use the corresponding header directory for Lua 5.1 or 5.3. Put the module
on `LUA_CPATH` and `common_library.lua` on `LUA_PATH`. The native verifier
builds the extension in the temporary program directory and accepts header
overrides such as `LUA51_INCLUDE_DIR`. Plain stream I/O needs only Lua.

The C11 and C++17 libraries use POSIX paths and file descriptors. Java
uses NIO.2 for symbolic link checks when available. On earlier Java
releases it invokes `/usr/bin/test -L` with the absolute path as a separate
argument, so a dangling link still counts.

| Operation                                   | Behavior                                                                                                                                        |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `isFile(path)`, `isDirectory(path)`         | Test for a regular file or a directory. Follow symlinks. Missing entries return false.                                                          |
| `isSymlink(path)`                           | Test the last path entry itself. A dangling symbolic link counts.                                                                               |
| `listDirectory(path)`                       | Return immediate names in Unicode scalar order including hidden entries and links, excluding `.` and `..`. Requires UTF-8 names.                |
| `realPath(path)`                            | Resolve an existing UTF-8 path and all its symbolic links to an absolute path.                                                                  |
| `fileSize(path)`                            | Return the byte count of an existing file.                                                                                                      |
| `makeDirectory(path)`                       | Create one directory given an existing parent. An existing directory succeeds.                                                                  |
| `removeDirectory(path)`, `removeFile(path)` | Remove an empty directory or a file entry respectively.                                                                                         |
| `renamePath(path, destination)`             | Move a file or directory to a fresh name on the same filesystem.                                                                                |
| `tryTruncateFile(path, size)`               | Return true after shortening an existing regular file to a nonnegative byte count, false for missing files, nondecreasing sizes and I/O errors. |

These examples assume accessible entries and no changes from another
writer during a size or entry-type check. The [path examples](../examples/rosetta/priority.md#testing-paths)
exercise the operations in temporary directories. The
[linked path check](../experiments/issue-57-session/linked-paths.mjs)
combines relative links, a dangling link, a UTF-8 byte count and ordered
names spanning both the basic and supplementary Unicode planes.

## Command-line arguments

[Page 403](../examples/rosetta/403.json) prints the argument list in order.
Pass false to skip the launcher name and true to keep it. Each argument
stays a single string, including an empty string or a value with spaces.

- C# reads `global::UniversalTranslator.CommonLibrary.CommandLine.ProcessArguments(false)`
  and Visual Basic uses `CommonLibrary.ProcessArguments(False)`. Both use
  the .NET runtime's argument vector. Swift uses `utProcessArguments(false)`.
  Pass true to include the path supplied by the launcher.
- C and C++ initialize the library with `ut_set_process_arguments(argc, argv)`
  at entry and call `process_arguments(include_program)` to read the list.
  C provides a managed `ut_file_lines` buffer and C++ a vector of strings.
- Java and Scala use `CommonLibrary.setProcessArguments(args)` at entry.
  Groovy passes its script instance and the implicit argument array to
  `CommonLibrary.setProcessArguments(this, args)`. Kotlin calls
  `utSetProcessArguments(args)`. These JVM launchers pass only user
  arguments. With `true`, the library prepends the entry class name,
  which is `Main` on Java and Scala. Reads return a fresh array or list.
- PHP uses `processArguments(false)` with the CLI argument vector. Perl
  uses `process_arguments(0)` and decodes each argument as UTF-8. Use
  `true` in PHP or `1` in Perl to include the script name.

## File bytes

JavaScript, TypeScript, Python, Ruby, Lua, PHP, C++, C#, Java, Rust, Dart, Julia,
R, Nim, D, Go, Kotlin, Swift (including Swift 1.2), Visual Basic, Groovy, Scala, Perl,
Lean, Rocq, Agda, Blood, Crystal, Elixir, Kova, Rattle and the ARM64, x86-64, LLVM, JVM,
CIL and WebAssembly hosts implement `read-file-bytes(path)` and
`write-file-bytes(path, contents)`. A read returns the complete file as an
array of integers from 0 to 255. A write validates that same range, then
creates or replaces the file. The operations preserve zero bytes and byte
sequences that cannot be decoded as UTF-8. [Copy example](../examples/programs/library/copy-file-bytes.js)

The ES5 profile uses `var utCommon = require('./common-library.cjs');` before
the first operation and calls `utCommon.readLine()`, `utCommon.readFileBytes`
and `utCommon.writeFileBytes`. Keep the module beside the script. Lean uses
`Array Int` with the binary file API. Rocq uses `list Z` and checks the
unsigned byte bounds before converting to the OCaml host's integer type.

Generated R byte-file programs load `common_library.R` from the working
directory by default. To run one from another working directory, set
`UT_R_COMMON_LIBRARY` to the path of the library file.

## Threads and TCP sockets

Python 3 and Rust implement the following operations. Both languages spell
the operation names with underscores in source. Import them from
`common_library` in Python or declare `mod common_library;` and import them
with `use common_library::{…};` in Rust. Translation adds the destination
imports whenever a program uses these operations.

| Meta operation                    | Effect                                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `thread-start(worker)`            | Start a native thread running a named zero-argument function that returns an integer.                      |
| `thread-join(handle)`             | Wait for that thread, return its result, and propagate a worker failure. Join each handle once.            |
| `tcp-listen(host, port)`          | Open a TCP listener. Port zero requests a free port.                                                       |
| `tcp-local-port(listener)`        | Read the listener's assigned port.                                                                         |
| `tcp-connect(host, port)`         | Connect to a TCP listener.                                                                                 |
| `tcp-accept(listener)`            | Wait for and accept one incoming TCP connection.                                                           |
| `tcp-send(stream, text)`          | Write the entire UTF-8 encoding of the text.                                                               |
| `tcp-receive(stream, byte-count)` | Read exactly that many bytes and decode UTF-8. A short read at EOF or invalid UTF-8 raises a native error. |
| `tcp-close(socket)`               | Close a connected stream or listener.                                                                      |

The [target registry](../data/system-targets.json) lists the profiles with
system support. Some use an isolated process or a task to compute the integer
result. Programs should join every worker once and avoid shared mutable state.

- Bash uses a process substitution and a private result pipe per worker.
  Its TCP commands start a Python 3 coprocess on first use. Keep
  `common_library.sh` beside the translated script.
- The MATLAB profile runs in GNU Octave. Workers require POSIX `fork` and
  pipes. TCP sockets and file truncation use the JVM bridge. Put
  `common_library.m` beside the script.
- The pinned Linux OpenGML interpreter uses its Unix FFI for worker
  processes and blocking sockets. Install it with
  [install-opengml.sh](../scripts/install-opengml.sh). From the repository
  root, run `cc -std=c11 -shared -fPIC common-library/gml_system.c -o ut_gml_system.so`
  and run the translation with that shared object in the working directory.
  The native verifier compiles and links it automatically. The FFI uses
  NUL-terminated text, so socket messages must exclude embedded NUL bytes.
- The [scalar profiles](../docs/scalar-languages.md) have additional
  restrictions on worker declarations and capability passing.

The [native examples](../examples/programs/objects-and-concurrency/) exercise
independent workers and a bidirectional, local TCP exchange.

## Rocq host I/O

Rocq programs with stdin, file, or command-line argument operations load
`common_library_io.v` after the action prelude. Actions sequence host calls
and stdout when the program is extracted to OCaml. Run these commands in the
directory containing the translation and both `common_library_io.v` and
`rocq_host_io.ml`. Copy `common_library.v` alongside them for translations
made with `--common-library`.

```sh
rocq compile program.v
printf 'let () = ignore (Extracted.main () "")\n' > run.ml
ocamlfind ocamlopt -thread -package rocq-runtime.kernel -linkpkg \
  rocq_host_io.ml extracted.mli extracted.ml run.ml -o program
./program 'first argument' 'second argument'
```

### Character input

`readCharacter()` consumes exactly one Unicode scalar from a valid UTF-8
stream. It returns an empty string at end of input. A NUL character is
data, and CR and LF are separate characters. Calling `readLine()` next
reads the rest of the same line, including any bytes already buffered.

Use `read_character()` in Python, Rust, C, C++, Fortran, Ruby and Perl,
`utReadCharacter()` in Go, `CommonLibrary.readCharacter()` in Java,
`utCommon.readCharacter()` in ES5, and `readCharacter()` in modern
JavaScript, TypeScript and PHP. Machine targets use the zero-argument
`read_character` host operation returning a text handle.

OpenGML uses the same Linux shared object as the worker examples. Its
`ut_gml_read_byte` returns a number so that a NUL byte survives the FFI.
The matching `ut_gml_write_byte` accepts an unsigned byte as a number.
When a program mixes character and line reads, both helpers consume the
same standard input buffer. Standalone line input needs no shared object.

### Binary standard streams

All machine targets share `read_byte()` and `write_byte(value)`. A read
returns one unsigned octet or -1 at EOF. A write emits the low eight bits
and returns zero on the machine stack. It has no result in Meta. Text and
byte input advance the same cursor. The WebAssembly CLI writes raw bytes.
The browser decodes adjacent byte writes as streaming UTF-8 for display.

### Line input

`readLine()` reads one UTF-8 line from standard input. It removes the
terminating LF or CRLF and preserves embedded NUL and bare CR. It returns
the remaining text for an unterminated final line and the empty string
on subsequent calls. The translator checks support for this operation
separately from text and binary file operations.

The PHP binding is `utReadLine()` to avoid the built-in interactive
`readline`. Java uses `CommonLibrary.readLine()` and C# uses
`global::UniversalTranslator.CommonLibrary.StandardInput.ReadLine()`.
Use `read_line()` in C++ and Julia and `readLine()` in Dart, D and Nim.

Go, Kotlin and Swift (including Swift 1.2) link the matching common library source and
use `utReadLine`, `utReadFileBytes` and `utWriteFileBytes`. Compile Swift 1.2 programs with
`CommonLibrarySwift1.swift` and the matching Darwin compiler. The current
profile links `CommonLibrary.swift`. Scala and Groovy call the lower camel case operations on `CommonLibrary`, including Scala
2.9 with Java 7. Visual Basic uses the same module with Pascal case names.
Perl uses `read_line`, `read_file_bytes` and `write_file_bytes`. Pass
`-I /path/to/common-library` to Perl so that `require "common_library.pl"`
uses the installed library even when the data directory contains a file
of that name.
