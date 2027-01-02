# Integer searches, identifier case and four-language functions

[Previous section](README.md)

## Integer searches

The contracts in [the integer search directory](integer-search)
are registered in [tasks.mjs](integer-search/tasks.mjs). They compare a JavaScript reference
with a different Python solution and expected rows. The independent solutions
use integer assignments, bounded searches and decimal output. The fixture
builder renders this small Python subset directly using separate templates
for the individual languages, without invoking the translator under test.
It compiles Java with `javac --release 8 -g:none` and WebAssembly with WABT.

See the [search algorithms and output formats](integer-search/README.md)
for individual pages, proofs and reproduction commands.

### Positional arithmetic

Run `bun experiments/issue-57-session/build-integer-search.mjs --check 12740 14144 21575`
to regenerate the sources and compare the binaries.

- Page 12740 checks all eight required inputs, including repeated zeros and
  cases without a successor. Exhaustive permutations verify the two searches
  that find a pivot and rebuild its suffix.
- Page 14144 checks the first 18 Disarium numbers, starting at zero.
  Both programs stop on a count. A separate decimal string calculation
  checks every candidate through 2,499, including the eighteenth at 2,427.
- Page 21575 prints 15 Bernoulli rows in order, one coefficient per line.
  Row n starts at zero-based offset n(n+1)/2 and ends with 2ⁿ. Adjacent
  parent sums check both binomial implementations.

The optional 22-digit permutation and the Disarium extension to 20 results
are outside these fixtures.

## Identifier case and Unicode names

[Case-sensitivity of identifiers](6667.json) names three dogs with the distinct
variables `dog`, `Dog` and `DOG`. The output must contain the three assigned
names in order. [Unicode variable names](7361.json) initializes the Greek
capital delta `Δ` to one, increments it and prints two. All four reference
languages are case-sensitive and allow this character at the start of a name.

- [Python identifiers](https://docs.python.org/3/reference/lexical_analysis.html#identifiers)
  use Unicode XID_Start and XID_Continue with underscore allowed initially.
  The parser compares names after NFKC normalization.
- [ECMAScript identifiers](https://tc39.es/ecma262/multipage/ecmascript-language-lexical-grammar.html#sec-names-and-keywords)
  accept Unicode ID_Start and ID_Continue characters. Dollar signs and
  underscores are also allowed, with join controls permitted after the first character.
- [Rust identifiers](https://doc.rust-lang.org/reference/identifiers.html)
  use XID_Start and XID_Continue. An underscore can start a longer name.
  Names use NFC normalization.
- [Go identifiers](https://go.dev/ref/spec#Identifiers) start with a Unicode
  letter or underscore and can also contain Unicode decimal digits after it.

Each file declares `"scope": "priority"` so that `probe-priority` runs the
four programs, all twelve directed translations, the [controlled inputs](priority.md),
[TypeScript and ES5](priority.md#typescript-and-es5-inputs),
[Lua](priority.md#lua-inputs), [Ruby](priority.md#ruby-inputs), [PHP](priority.md#php-inputs),
[Perl](priority.md#perl-inputs), [R](priority.md#r-inputs), [Julia](priority.md#julia-inputs) and the [Python editions](priority.md#python-editions)
with each engine. The full inventory reports both files as incomplete until
the other 34 textual profiles and both binary inputs are present. Case-insensitive
languages need an independent one-dog observation for the first task, and
languages limited to ASCII need their identifier restrictions recorded for
the second. The three-dog observation cannot stand in for either requirement.

## Four-language functions

The [independent functions](priority/functions.mjs) share a list of input
tuples and expectations. A small generator writes the calls and print
statements for each language. It never uses the production translator.
The [line programs](priority/line-input.mjs) share the common library's
standard input operation. They read a count or signed pairs from the stream.
The line reader normalizes CRLF and preserves spaces in text. The examples
use the valid input format specified on each page. Run the following checks
after changing a function or an input program. Pass page numbers to
regenerate or check just those files. The builder checks every requested
page number before writing the first file. Omit the numbers for a full run.

```sh
node experiments/issue-57-session/build-priority.mjs --check 657 1216
node experiments/issue-57-session/build-priority.mjs --check
bun test js/tests/rosetta-progress.test.js
bun experiments/issue-57-session/priority-probes.mjs - 657 1216 1390 1975 7959 7961 9920 11503 14340
bun experiments/issue-57-session/priority-probes.mjs - 5982 7241 7293 10225 10451 10522 13641
bun experiments/issue-57-session/priority-probes.mjs - 10558 12980 13055 6587 13607 13614 9549 14323 1203 10409
bun experiments/issue-57-session/priority-probes.mjs - 22666 14321 2469 6120 20283
bun experiments/issue-57-session/priority-probes.mjs - 9740 423 7375 424 3160 10065 21333 11633 13953 13979
bun experiments/issue-57-session/priority-probes.mjs - 12639 12643 1454 12615 12617 3171 10223 8617 14027
bun experiments/issue-57-session/priority-probes.mjs - 1141 6990 7385 402 13967 1990
bun experiments/issue-57-session/priority-probes.mjs - 4486 9809 9863 14232 5191 10848
bun experiments/issue-57-session/priority-probes.mjs - 2437 5351 7423 7826 10463 11585
node experiments/issue-57-session/priority-exhaustive.mjs
```

Use a built Rust translator in place of the dash to exercise both engines.
The hosted `probe-priority` jobs also translate the independent JavaScript
program to C, Ruby, C++, Java, TypeScript, ECMAScript 5, PHP, PHP 5, Perl,
Python 2.7, 3.5, 3.12 and 3.13, Lua 5.4 and 5.1, and R with each engine.
They run every result, read it back and check the recovered JavaScript.
The hosted runners use Bun for TypeScript and Node 0.10 for ES5. Set
`LUA` to select the default Lua interpreter (CI uses `lua5.4`). Install
both Lua development packages for native I/O. With Rscript and the
pinned runtimes on your path, reproduce a single program with
`UT_JS_RUNTIME=bun LUA=lua5.4 bun experiments/issue-57-session/probe-rosetta-targets.mjs 10451 c,ruby,cpp,java,typescript,javascript@es5,php,php@5,perl,python@2,python@3.5,python@3.12,python@3.13,lua,lua@5.1,r target/debug/universal-translator`.

Every priority shard also checks Nim, Julia, Dart, Zig, Scala, Scala 2.9,
Kotlin, Groovy, C#, Swift, Visual Basic, D, Ada and Pascal. In both
engines, CI checks meaning in both directions and runs the recovered
JavaScript with each task's fixtures. The result table labels these
rows `(readback)` because this step does not run the target code.
Repeat these checks alongside the four native languages for a single page
with `bun experiments/issue-57-session/priority-probes.mjs target/debug/universal-translator --readback 10451`.
Use `ROSETTA_VERBOSE=1` to see the individual checks.

These generated translations supply no independent inputs. The complete
inventory reports all four-language files as incomplete.

The [task list](priority.md) describes the input choices and expected behavior.

The [string programs](priority/strings.mjs) include the existing Unicode
scalar operations each source calls. The expected rows for list order
compare UTF-8 bytes so supplementary characters sort by scalar value.
The [sequence programs](priority/sequences.mjs) test both growing arrays
and indexed writes into preallocated storage.

## Jacobsthal and Pell numbers

Run `bun examples/rosetta/jacobsthal-numbers.mjs` for the first 30 terms of
each Jacobsthal sequence, 20 oblongs and ten primes. The [portable programs](integer-search/jacobsthal.mjs)
on page 14186 print each oblong as two rows. Multiply the first by 1,000 and
add the second to recover the product even when it exceeds 32 bits.

Run `bun examples/rosetta/pell-numbers.mjs` for the Pell and Pell-Lucas
sequences, rational approximations to √2, probable prime terms and indices,
Newman–Shanks–Williams numbers and Pythagorean triples. The [example](pell-numbers.mjs)
uses exact integers through P(89). The prime test screens candidates with
fixed bases. The tests compare the indices with [OEIS A096650](https://oeis.org/A096650).

The [portable Pell programs](integer-search/pell.mjs) on page 14192 use a
finite sieve with divisors from [OEIS A364820](https://oeis.org/A364820).
Each of the first ten groups contains ten rows. Read the Pell and Pell-Lucas
terms, the numerator and denominator, the whole part and six fractional
digits truncated toward zero, the NSW number and the three sides. Pad the
fraction on the left with zeros. The last ten groups each contain an index
and four base-500,000,000 digits of the corresponding prime, largest place
first. The sieve covers terms through P(89).

## Prime triangle

Run `bun examples/rosetta/prime-triangle.mjs` to see one valid row and
the number of arrangements at each size from 2 through 20. The first
entry is 1 and the last is the row size. Each adjacent pair sums to a
prime. The [generator](prime-triangle.mjs) yields a fresh array per row.
The optional `--all` flag prints every arrangement, including 1,588,162
rows at size 20 alone.

[Page 14224](14224.json) checks every row and the counts at sizes 2
through 9. This keeps the decimal representation of each permutation
within a signed 32-bit integer in the portable examples.

## Sorting with a callback and stable keys

Run `bun examples/rosetta/sorting.mjs` or `python3 examples/rosetta/sorting.py`.
Both examples use a comparison callback to sort words by decreasing
code point count and then by the lowercase word. They sort the city
table twice, each time starting with the original order. For the city
key, US Birmingham precedes UK Birmingham. For the country key, UK
London stays first.

The built-in [JavaScript array sort](https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.sort)
and [Python sorted](https://docs.python.org/3/howto/sorting.html#sort-stability-and-complex-sorts)
both guarantee stability for equal keys. The [JavaScript](sorting.mjs)
and [Python](sorting.py) files demonstrate tasks 344 and 2208 with their
native libraries. The [portable audit](2208.json) uses four independent
programs to check the row order observed with JavaScript's built-in sort.
They also detect reversed ties and out-of-order keys. These checks make
no claim about stability guarantees in other languages. Custom sorting
in task 344 still needs cross-language coverage.
