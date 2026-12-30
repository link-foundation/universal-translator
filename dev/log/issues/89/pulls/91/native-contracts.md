# Rattle contracts and C definitions

The [added requirements](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8163007538) cover [Rattle](issue-88.json) and [C macros](issue-98.json). The [macro follow-up](issues-98-comments.json) asks users to be able to select the representation.

## Rattle

The [reported feedback](rattle-feedback.jpg) challenges the distinction between Rust syntax and Rattle's specifications and proofs. Sharing an expression writer cannot recover a postcondition after it has been discarded. The parser now separates native annotations and ordered specification terms from executable code. The target writer checks the function signature before restoring a contract. Translating to Rust with obligations fails explicitly.

Reproduce with the [identity library](../../../../../../examples/rattle/README.md) from the repository root.

```sh
node bin/universal-translator.js translate rattle rattle examples/rattle/identity/src/lib.rt --all-or-nothing
bun test js/tests/rattle-contracts.test.js js/tests/rattle-project.test.js js/tests/grammar-compositions.test.js
```

* [Before](rattle-before.png) and [after](rattle-after.png) show the same input in the playground. Playwright also checked the diagnostic when switching to Rust.
* The compiler, library and parser are pinned to [Rattle b49407d](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c). Both the original and the re-emitted source passed interface and MIR checks. Returning a boolean in place of the integer failed the compiler check.
* Verification under bounded x86-64 emulation reached logic after interface and MIR and stopped with signal 5. The [upstream scheduler](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/bazel/proofs.bzl#L43-L52) budgets 3,600–5,000 MB for the proof stages. The local container allows 1.94 GiB. The signal alone does not establish the cause. The [hosted run](https://github.com/link-foundation/universal-translator/actions/runs/52421558201/job/162158582825) on `0272380dd` completed the same proof stages. Lines 284–290 report seven interface and MIR checks. Line 291 confirms verification of the translated identity library against its original proof.
* Typed function round trips cover only part of the language. Complete crate translation, all invariant and proof forms, and proofs of the other libraries remain open.

## C to C++

The original expression reader failed at the first `#` on line 1. The [supplied table](../../../../../../examples/translation/c-macros/conditions.h) spans physical lines, ends in a continuation and has nested arguments. Read logical directives before parsing expressions and track delimiters while scanning callback rows. Keeping the definition by default preserves the calling convention. A rectangular table permits the [alternative C++17 representations](../../../../../../examples/translation/c-macros/README.md). Selecting a different representation can require caller changes.

```sh
node bin/universal-translator.js translate c cpp examples/translation/c-macros/conditions.h --all-or-nothing --cpp-macros constexpr
bun test js/tests/c-macros.test.js
(cd rust && cargo test -j 1 --test c_macros)
```

The JavaScript tests include compile-only C++ assertions for each option. Playwright checked the default and [constexpr output](c-macros.png). A guarded definition list previously failed at the first `#`. The readers now retain an outer guard, includes, single-line and multi-line comments and `#pragma once`. The compile test includes the generated header twice and asserts the resulting table values. Expanding dependencies or rewriting arbitrary callers would require a preprocessing context and use-site analysis.

A nested conditional in a guarded table also used to fail at the first
`#`. Both suites now edit a build flag through CHeaderConditional tokens
and check malformed branches. C++17 static assertions select all four
alternatives, including configurations where the first definition is
inactive and the generated table still needs the standard headers.

The previous C reader stored an X-macro as a single replacement string,
so a rule could not select the second argument of a row. Each CDefine
now carries CMacroRow nodes for a rectangular callback table. The
CMacroField tokens include the original comments and nested punctuation.
The two macro suites change one number in a nested call through these
fields and check both the preserved spelling and the C++ visitor. Other
replacements retain their preprocessor spelling.

### Proof statements in a branch

Translating the [claims example](../../../../../../examples/rattle/claims/src/lib.rt)
used to send the AnTT equality sign on line 6 to the executable parser.
The reader now records the two propositions at their statement boundaries.
The [reproduction](../../../../../../examples/rattle/README.md#translate-a-local-claim)
passes the pinned compiler's interface and MIR stages for the input and the
translated output. The JavaScript and Rust regression tests also cover
consecutive claims, nested braces, malformed statements and a target that
cannot preserve the claims. Proof discharge remains unverified.

### Ghost fields

The [Even example](../../../../../../examples/rattle/even/src/lib.rt) used to
fail with `expected function`. Both readers distinguish the runtime field
from the proof of evenness. The original and translated declarations
passed the pinned compiler's interface and MIR stages. This checks the
declaration in isolation, without the reference's separate model implementation.

The [generic Block](../../../../../../examples/rattle/block/src/lib.rt)
reproduced a second failure at the comparison on line 4. The parser
expected the body immediately after the struct name and missed the type
parameters. The input and the translated declaration both passed the
compiler's interface and MIR checks. Regression tests also check a
qualified type with nested arguments, malformed arrays and duplicate
parameters.

### Associated ghost members

The [Counter example](../../../../../../examples/rattle/model/src/lib.rt)
failed with `expected function` on the public trait. Both translators now
keep the type declaration and the implementation of the ghost member in
separate nodes, and record the executable constructor fields independently
of its postcondition. The source and JavaScript round trip passed the
pinned compiler's interface and MIR stages. The [example guide](../../../../../../examples/rattle/README.md#traits-and-implementations)
lists the method forms covered. The regression tests reject duplicate
members, swapped declaration and assignment operators, missing semicolons
and unsupported expressions.

### Runtime helpers

Rosetta pages 2206 and 22873 reproduced a failure while reading generated
Rattle. The contract extractor consumed the configuration attributes on
the replayable random helper. That changed its signature and exposed a
bitwise operator to the scalar parser on line 27. Both readers now exclude
the exact helper definitions that the runtime reader validates. Changing
a helper still fails validation. The contract tests exercise both cases.

### Typed proof parameters

The [limit example](../../../../../../examples/rattle/limit/src/lib.rt)
initially failed with `expected a braced AnTT proposition` at the colon.
The compiler [parses a ghost name and colon](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/compiler/syntax/src/parser/signatures.rt#L281-L303)
before the type. After correcting the clause parser, writing the same example
failed the signature check because the shared scalar writer widened both
`u8` positions to `i64`. The writers now retain integer widths on the routine
and verify the reconstructed signature before restoring its contracts.
Run `node bin/universal-translator.js translate rattle rattle examples/rattle/limit/src/lib.rt --all-or-nothing`.
The source and nonempty JavaScript output both passed interface and MIR
checking with the pinned compiler. The tests also exercise starred and
quoted clauses at the syntax level.

### Composed grammar

The composed Rattle grammar previously rejected declarations such as
`pub struct Block<T>` and `impl<T> Model for Cell<T>` before reaching
their specifications. The clause generator checks the contextual
keywords against the pinned compiler and follows its syntax for quoted
targets, starred conditions and typed ghost parameters. Run
`node --test js/tests/grammar-compositions.test.js` from the root to
parse all six example libraries and reject malformed contract heads.
The production coverage test checks the corresponding ontology mappings.

### Imports in executable modules

The [compiler reference's Model example](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/docs/REFERENCE.md#L213-L235)
lost `use std::marker::Model;` on translation. To reproduce without the
standard library, prepend `use crate::Score as Points;` to the model
example and change `impl Score` to `impl Points`. The compiler reports
`nothing named Points is in scope` at line 8 of the output without
the import. The original and the translated version with the alias
passed interface and MIR checks. The Rattle import reader keeps nested
groups, aliases, globs and public re-exports in the program import list.
The writer restores those imports before the declarations that depend on
them. AnTT imports remain separate. Both contract suites test the alias
and reject incomplete paths, absent semicolons and malformed groups.

### Borrowed slices and integer inference

The [counting example](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/docs/REFERENCE.md#L338-L361)
failed with `signature changed during emission`. Translating the body
without the contract exposed three problems. The type writer treated
`[u32]` as a generic argument, the loop writer borrowed the slice a second
time and the declaration writer forced the counter to `i64`.

Run `node bin/universal-translator.js translate rattle rattle examples/rattle/readings/src/lib.rt --all-or-nothing`.
The executable loop now reads `for &x in readings`. Both contract suites
check the slice and the inferred and explicit widths of the counter. The
grammar composition test also parses the original source. A standalone
interface check of the original stopped at `this needs the lang item
ref_slice` on line 2. The compiler needs its core library here. Native
verification of that example remains open.

### Updating a field before an indexed method call

Run `node bin/universal-translator.js translate rattle rattle examples/rattle/stack/src/lib.rt --all-or-nothing`.
The shared-receiver parser rejected `mut` with “expected self”. Even with
the receiver corrected, its body reader only accepted a projection or a
constructor with integer fields. Both engines now distinguish the receiver,
typed inputs, ordered writes and trailing expression. The regression in
`js/tests/rattle-contracts.test.js` changes the decrement and index in the
tree. The paired Rust test checks the same nested call and rejects an
update through a shared receiver.

The [counter and stack examples](../../../../../../examples/rattle/README.md#mutable-method-receivers)
isolate compiler checks from grammar checks. With one thread under x86-64
emulation and a 64 MiB stack, the pinned compiler returned identical
1,179-byte interfaces and 570-byte MIR files for the original and translated
counter crate including `reset(&mut self)` and `identity(self)`. Before the
change the translator required a return arrow even for unit methods. The
paired tests also cover statement calls and indexed writes in the stack
syntax fixture. These checks stop before proof verification.

The standalone compiler accepted both `get(&self) -> &u8` and
`get_mut(&mut self) -> &mut u8` on the same counter. The translator
previously stopped at the return type with “expected identifier”. With
the getters the compiler returned matching 1,511-byte interfaces and
776-byte MIR files. The [Rattle dialect tests](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/sizes/src/main.rt#L43-L51)
also use references to indexed elements. The translation tests check
these places and distinguish `&pin mut` from `&pin const` in both engines.
Pinned projections require the library's `pin_ref` language item, which
the standalone compiler reported missing. They have syntax coverage only.

### Ordinary declarations

The compiler accepted [the scoring trait](../../../../../../examples/rattle/score/src/lib.rt)
before the translator could read it. Running
`node bin/universal-translator.js translate rattle rattle examples/rattle/score/src/lib.rt --all-or-nothing`
stopped at `trait` on line 1. The declaration reader was enabled by
proof keywords elsewhere in the file. It also required a ghost field
inside a struct. Both engines now recognize these declarations directly
after excluding verified runtime helpers. The original and translated
files produced identical interfaces (1,058 bytes) and MIR (326 bytes)
with the pinned compiler. The grammar test covers the complete file.
The JavaScript and Rust tests inspect the field projection, and the
JavaScript test also round-trips each declaration in isolation.

### Crate defaults

Translating the revised [limit library](../../../../../../examples/rattle/limit/src/lib.rt)
failed on the first `#`. The reader recognized item attributes but skipped
the `!` form that sets [defaults for the crate](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/docs/REFERENCE.md#L143).
Each ordered `RattleCrateAttribute` now stores the name and arguments.
Both readers reject misplaced defaults. Conversion to a target that would
drop the contract fails even when the function has no explicit clauses.

Run the identity translation above with `limit` in place of `identity`.
The pinned compiler accepted both versions through MIR. Their interfaces
were byte-identical. The source uses a tail expression and the translation
uses an explicit return. Their MIR files differ (135 and 137 bytes).

### Multi-file modules

The [metrics library](../../../../../../examples/rattle/metrics/src/lib.rt)
failed a round trip even though the import list contained `mod sample`.
The writer filtered the list to `use` declarations, leaving a re-export
of an undeclared module. The base import reader also rejected `pub mod`.
Both engines now read and write private and public module declarations.
The tests distinguish a library containing only re-exports and declarations
from a program with an explicit empty entry point. The pinned compiler
produced identical interface (895 bytes) and MIR (352 bytes) files for
the two source files and their JavaScript translations.

The original proof check replaced only the crate root after copying the
directory. A module could therefore reach the compiler without passing
through translation. The project command now translates each source under
`src/` and retains the original proof files. The project tests require a
change to a nested function body and check that one malformed module stops
the translation without damaging an existing output directory.

### Generic methods and trait bounds

The pinned compiler's mixed dialect example declares a generic method.
Translating `examples/rattle/relay/src/lib.rt` from Rattle to Rattle with
`--all-or-nothing` reproduced the failure `Rattle contract: expected (`.
The reader assumed the argument list immediately followed the method name.
Both engines now record method type parameters separately from value
parameters and preserve ordered bounds on methods, traits, implementations
and structures. Paired Rattle contract tests cover nested type arguments,
qualified and relaxed bounds and malformed lists.

For Relay, the JavaScript translation matches the source byte for byte.
The pinned Rattle compiler emitted the same interface (1,341 bytes) and
MIR (382 bytes) for each. The library has no attached proof.

### Positional fields

The compiler's mixed dialect example uses both unit and tuple structs.
Translating [Pair](../../../../../../examples/rattle/pair/src/lib.rt)
with the strict Rattle command reproduced “expected function”. The reader
expected a brace-delimited body after every struct name. In both engines
the tree now distinguishes a unit struct from a tuple with no elements
and a named struct with no fields. Positional fields carry their index,
type and visibility. Calls retain argument order and projections can
appear on either side of a method assignment.

The composed grammar also rejected the constructor's return type at
line 4, column 40 because the keyword list reserves `Self`. It now
recognizes that type explicitly. The grammar experiment accepted all
13 local library roots before and after strict JavaScript translation.
Pair produced the same compiler interface (1,159 bytes) and MIR
(479 bytes) before and after translation. The paired regression suites
cover missing commas and semicolons, malformed projections and nested
constructor calls.

### Comments before library declarations

The pinned [field-order library](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/field_order/held/src/lib.rt)
reproduced two failures. The executable grammar rejected its first line.
Strict translation moved the license into a synthetic `fn main()` because
extracting the crate attribute left the comments in executable input.

The composed grammar recognizes line and block comments and reconstructs
their bytes. Both readers attach leading comment nodes to crate attributes,
ghost imports, structures, traits and implementations. The writers keep
the markers for file and item documentation. Paired contract tests cover
a library with no entry point. For the upstream library, the pinned
compiler produced identical interfaces and MIR before and after JavaScript
translation when given the same crate name and source path.

### Exit status and numeric conversions

The [division program](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/divide.rt)
returns a signed quotient as an unsigned exit status. Its conversion
disappeared when the Rust adapter treated every cast as a width hint.
The main routine also lost its result type. Reproduce by passing the
upstream file to `translate rattle rattle FILE --all-or-nothing`.

Both readers now retain the exit type, including an explicit zero return,
and bind numeric casts between unary operators and products. The paired
contract tests cover chained conversions, signed operands, floating-point
result widths and unknown targets. The promotion and power tests also
check readback of the conversions generated for portable arithmetic.

The compiler checked the interface and MIR of the translated
[status example](../../../../../../examples/rattle/status/src/main.rt).
Both versions of the upstream division example produced the same 271-byte
interface. Compiling either body in isolation requires the core library
for operations such as signed division.

The [hosted compiler run](https://github.com/link-foundation/universal-translator/actions/runs/52433011281/job/162197021056)
built the pinned core interface and checked all seven translated addition,
subtraction, division and remainder programs. It also checked the local
libraries and the exit-status program, including the original AnTT proof
for identity. The other MIR checks do not establish proof validity.

### Borrowed array arguments

Translating the upstream [index program](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/index.rt)
with the same strict command produced `index(vec![1, 2], 2)` despite the
`&[u8]` parameter. The portable text reader dropped the borrow, and the
array writer then allocated a vector. Native routines now retain the
borrow, its mutability, the array elements or repetition and the parameter
type. Both contract suites check shared, mutable, empty and floating-point
inputs, repeated translation, and a portable slice call translated to Go.
The optional compiler check includes the upstream out-of-bounds example
without running it.

The upstream [range program](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/range.rt)
also returns a borrow. Reading it stopped at the two dots in
`&bytes[start..]`. The native reader now distinguishes indexing from
slicing and keeps both optional bounds and the inclusive endpoint flag.
Both contract suites cover six range shapes, reject an inclusive range
without an endpoint, and check that a second translation preserves the
slice return type and the caller's length conversion.

### Free functions with type parameters

The upstream [generic arithmetic example](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/generic.rt)
stopped at the opening angle after `square`. Both readers now keep
function type parameters distinct from value parameters. The method
bound reader also handles associated type bindings such as
`Mul<Output = T>`. Contract emission rechecks the entire signature,
including the binding. The two contract suites check that the function's
type parameter does not authorize a free `T` on another function.
The file's inner documentation must precede its first import and retain
the `//!` marker on retranslation.

### Qualified slice operations

The [index by path](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/index_by_path.rt)
and [mutable index by path](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/index_mut_by_path.rt)
programs stopped at the dereference operator. The translator now
distinguishes the qualified call, dereference and store. In particular
the mutable operation must still assign through the reference returned
by the call. The two contract suites cover files without crate attributes
and a translation to Go with similar text inside a comment and a string.

### Polling a future twice

The upstream [late poll example](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/late_poll.rt)
stopped at the closing parenthesis of `ready(())`. Replacing the unit
value with an integer in a probe exposed a second problem. The two
`let _` statements became declarations with empty names, and the call
lost its mutable borrow. The native reader now gives the unit literal
and discarded values separate nodes. The method receiver, arguments
and explicit borrows survive translation. The native writer restores
explicit local mutability even when a method changes the value without
assigning to the variable. Both contract suites check repeated calls
and distinguish shared from mutable borrows. The compiler check only
builds the example, since the second poll is expected to panic.

### Macro definitions and inline modules

The [macro arithmetic case](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/panics/from_macro.rt)
stopped at the macro name with “Unexpected next after statement”. Expanding
the addition in the defining scope would lose the caller's checked
arithmetic. Each arm now carries a matcher and expansion as balanced
token groups. Whitespace between punctuation, repetitions and quoted
delimiters survive. Inline modules own their attributes, declarations
and calls. A call can therefore use a macro from a different dialect
without changing the dialect of surrounding code.

Both contract suites exercise two arms, an imported macro, an expression
in a module function, a second translation and malformed delimiters.
The composed grammar recognizes the definition and module. The opt-in
compiler check translates and checks the upstream example alongside the
other panic cases. No panic case is executed.

The [exported macro project](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/macros)
uses a second crate to declare a function and a module at the call
site. Both source trees are translated separately. The manual job
builds the pinned standard library signatures and layouts in dependency
order and checks the translated main crate with the signatures of
core, std and the translated writers crate. This checks cross-crate
resolution through MIR. Upstream supplies no proof for this example.

A standalone `writers::hello!(foo);` used to acquire a synthetic entry
point. Both engines now recognize item calls without a preceding macro
definition. They retain nested square and round groups and the optional
terminator of a braced group. The contract suites check that a nonportable
call such as `assert!(true)` cannot leak into Go, while verified runtime
helpers and ordinary `println!` still use their portable operations.

### Lifetimes and coercions in free functions

Translating the pinned [empty slices](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/empty_slices/src/main.rt)
example exposed three independent errors. The lexer treated a lifetime as
the start of a character literal. The writer rejected explicit type arguments
on a resolved local function. Finally the local binding lost the annotation
that coerces a mutable array reference to a mutable slice. Inferring the
array type here would change the type of the reference passed to `take`.

Both readers now reuse the recursive declaration grammar for nested
references. The local binding carries the slice type in Meta. The paired
contract tests check the signature, explicit type argument and coercion on
two translations. The manual compiler check includes this example,
`long_arrays`, `boxed_lookup`, `borrowed_cow`, `open_number` and `mixed`.
The mixed crate uses a Rust dialect module. Its tuple fields bind before
dereference and casts. The two readers also recognize these fields in
standalone routines without a dialect attribute. The dialect survey
found 34 stable JavaScript translations among 75 regular upstream source
files. This measures readback stability only. The remaining failures include
method bodies, patterns, function pointers and closures.

The `shared_witness` crate combines associated type bindings, fixed array
arguments, bitwise unions and indexing a field of a call result. The first
read of `make(x).0[0]` preserved the tree, but the array writer treated the
field name as the entire receiver and emitted `0[0]`. The paired contract
tests compare the emitted receiver to its input for projections, generic
calls and borrowed method arguments. The manual compiler job checks the
translated crate against the pinned interfaces.

### Rattle library and dialect audit

Run `bash scripts/check-rattle-dialect.sh` to check readback for all 212
dialect and 1,049 library paths at the pinned revision. The JavaScript
survey passed both sets after the layout and binding fixes. Setting
`UT_RUST` to the CLI path also checks Rust. The survey compares each
engine's first and second outputs independently. A stable output can
still differ from its input.

The [compiler log for 085539286](https://github.com/link-foundation/universal-translator/actions/runs/52535302809/job/162538955281)
records the identity proof and successful checks for 153 positive
projects and four setup projects. All ten expected rejections matched in
order, including the case where moving main had reordered errors. Lines
657–1257 report 100 layout errors in the translated core library. Trimming
both ends of an AnTT proposition placed its first line beside the opening
brace. The compiler requires a line break there for multiline terms.
The paired rattle-values and rattle_library regressions preserve both
the newline and relative indentation. The manual compiler workflow builds
all nine translated interfaces in dependency order. It checks a separate
identity proof and makes no claim about the other proofs.

The [next compiler run](https://github.com/link-foundation/universal-translator/actions/runs/52539709093/job/162554069182)
reported seven type errors in lines 641–683. For example, inserting a
semicolon after the final expression in an if branch replaced an optional
duration with the unit value. Translate a function ending in
`if x == 0 { None } else { Some(x) }` to reproduce it. The paired branch
tests check both value expressions and statements with trailing comments.

The [compiler run on c1eaacdeb](https://github.com/link-foundation/universal-translator/actions/runs/52546148073/job/162576272090)
passed. The log contains 187 interface and MIR checks, the identity proof
at line 305, and ten matching diagnostic files at lines 636–645. Lines
646–654 show translation of the nine libraries, followed by a successful
interface build against those translated dependencies. This covers 812
native source files and does not establish proof validity outside identity.

To check for changes that readback can miss, stage the nine crates with
`scripts/rattle-project.mjs translate-library` as in
`scripts/check-rattle-contracts.sh`, then run

```sh
bun experiments/issue-89/rattle-token-changes.mjs "$RATTLE_LIBRARY" "$work/translated" --comments-only
```

At ea6988713 the 812 translated native modules have identical comment
text and counts per file. An earlier comparison found losses in 102
files including method statements, fields, macro rules and array rows.
Omit the last option to inspect other token counts, excluding parentheses
and commas. This comparison flags potential changes such as an inserted
numeric cast, an extra where before logic or a shadowed local gaining mut.
It cannot detect reordered tokens, prove equivalence or validate types.

### Checking declaration and comment order

At cfb15daf2, translating a file twice gave stable output even when the
first pass moved a declaration. For example, `pub(crate) mod steps;`
followed by `mod plain;` moved the latter to the import prelude. Only
files with macros or external declarations kept the position of a type
among free functions. A comment-only library acquired a main function.

The dialect check now compares each engine's output with the input,
recording the sequence of comments and identifiers immediately after
declaration keywords. This caught differences in 42 of 212 dialect paths
and 191 of 1,049 library paths. The JavaScript check now passes both
sets. Both readers record the number of preceding functions and keep
mixed module declarations together. The writers preserve the block
comment between a macro name and its argument group as a block comment
on the resulting statement. This check complements the compiler tests.
It does not detect all changes to expressions or comment placement.

### Proofs across crate boundaries

The [pinned compiler run](https://github.com/link-foundation/universal-translator/actions/runs/52560371469/job/162625741361)
verified the translated limit and identity libraries separately (lines
292 and 308). An interface alone contains too little information to
use those proofs in a consumer. Previously the verification command
rejected dependencies and the programmatic checker ignored a list of
source directories. The project regression saw neither provider reach
the typing step.

The [API example](../../../../../../examples/rattle/api/src/lib.rt)
re-exports both functions. Follow the [source dependency
instructions](../../../../../../examples/rattle/README.md) to reproduce.
The verifier follows the pinned [proof build rules](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/bazel/proofs.bzl#L226-L291).
It checks each library before using its interface, layouts and contracts.
Typing takes the preceding contracts and a binary verdict consumes the
typed dependencies first. The compiler rejected an extensionless layout
path, then accepted all three translated interfaces and MIR outputs with
the paired .rti and .rtc names. Tests in `js/tests/rattle-project.test.js`
also cover invalid proofs, missing outputs and cleanup. The hosted
workflow verifies the translated chain with its original AnTT inputs.

The [three-library proof run](https://github.com/link-foundation/universal-translator/actions/runs/52566608826/job/162647494645)
accepted the translated API against both source dependencies at line 305.

### Rattle examples

The pinned checkout contains 169 example sources including 14 links
into third-party example trees. The first JavaScript survey passed 150.
Some of the remaining methods used indexed receivers, nested branches,
labelled loops and reborrowed fields. Separate failures involved multiline
rest patterns, destructuring in routine and closure inputs, ABI-qualified
functions and comments between vector elements. For instance, removing
`pub` from a function with a commented `vec!` exposed a second reader
path that rejected the comment as an expression.

Run `bash scripts/check-rattle-dialect.sh` with `UT_RUST` pointing to the
translator. It checks the example paths alongside the library and dialect
trees. The local JavaScript audit passed all 169 examples, 1,049 library
sources and 212 dialect paths. These counts measure stable translation
and the order of comments and declaration names. Compilation and proofs
have their own opt-in checks. Focused regressions are in
`js/tests/rattle-examples.test.js` and `rust/tests/rattle_library.rs`.

### Rattle programs

The same command now checks the pinned `rattle/tests/programs` tree with
`--programs --include-rs`. Its 197 paths include two links into Verus and
Nomicon. The first JavaScript pass translated 180 twice with stable
landmarks. Pin projections, ghost parameters, associated imports, level
predicates and applied types brought that to 192. Five cases remained.

| Program | Reproduction and change |
| --- | --- |
| `assembly/avx512_copies` | Comparing two `&str` parameters introduced a helper and a new declaration. Native Rattle can order the UTF-8 strings directly. |
| `impl_trait/pipes` | An `async move` method body treated `async` as an unknown local. Use the block reader for async expressions. |
| `keyed/oneshot` | The checker traced a store through `self.0.lock()` to an immutable receiver. The standard mutex returns a writable guard. Limit this rule to plain field stores through a zero-argument lock method. The regression suite also rejects stores through `get()` and `lock(message)`. This syntactic check cannot establish the return type of a custom method named `lock`. |
| `queue/tasks` | Method closures with preconditions needed the closure reader to keep their proof terms intact. |
| `blocks` | The expression lexer rejected `≡` in an async postcondition. Read the balanced clauses before the body with the same grammar as closure contracts, with or without `move`. |

The JavaScript rerun passed all 197 programs and all 326 focused tests,
including six regressions that failed before the final fixes. The 1,049
library, 212 dialect and 169 example checks still pass. The script runs
both engines when supplied the Rust executable. These checks do not run
the programs or establish that their proofs hold.

### Compiler syntax

At the same revision, the initial JavaScript check passed 88 of the 106
source files in `rattle/compiler/syntax`. In a match, the scrutinee,
alternatives and arrow can end on separate lines. A newline before
`else` can also belong to a local binding. The other failure involved
a loop that destructures a borrowed record or a nested tuple. Reusing
the match pattern reader handles both, while simple loop names remain
editable as individual bindings. The small regression with no additional
contract syntax also tests that the parser selects the right grammar.

Run `bun experiments/issue-89/rattle-dialect.mjs rattle/compiler/syntax --syntax --include-rs`
with the compiler checkout at `rattle` and its linked sources available.
All 106 passed the JavaScript readback and declaration order checks,
including six links into the Rust and rust-analyzer source trees. The
328 focused JavaScript tests passed. The matching Rust tests live in
`rust/tests/rattle_library.rs`. The audit uses both engines when
`UT_RUST` points to the Rust CLI.

### Compiler modules

Point the same audit at `rattle/compiler` with `--compiler --include-rs`.
Pass paths relative to that directory to isolate a failure. For example,
`UT_RATTLE_TRACE=1 bun experiments/issue-89/rattle-dialect.mjs rattle/compiler --compiler --include-rs resolve/src/scope/search.rt`
limits tracing to one source. A missing selection fails the check. The
listing and verified commands share one source, counted once. The audit
checks that vendor links resolve to the corresponding module.

The initial JavaScript run covered 1,437 files in a sparse checkout that
excluded backend and proving. Of these, 1,367 passed. Six more passed
after allowing tuple and slice patterns in method parameters and rest
patterns in closures. The paired tests also reject repeated bindings
and writes through shared references. The sample measures readback of
the selected files only. It does not establish full compiler coverage.

After the fixes through d9909e46b, 1,409 of those 1,437 files passed
JavaScript readback. For example, the reader now preserves comments
on record fields and updates in `borrowck/src/regions/shapes.rt` and
nested conditional values in `typeck/src/checker/control.rt`. The
352 focused JavaScript tests and the separate 197 program checks
passed. The compiler sample still includes failures in patterns,
casts and comments between expressions.

At 0f59553e1 the same compiler sample reached 1,420 of 1,437.
The reader now handles generic constructor patterns, comments on
binary expressions, absolute paths, lifetime binders and foreign
calling conventions on function pointer types. All 362 focused
JavaScript tests passed. Separate checks passed for 1,049 library
files, 212 dialect files, 169 examples, 197 programs and the 106
syntax files included in the compiler sample. The 17 remaining
failures include deliberately invalid inputs such as the integer
to boolean cast in `typeck/tests/cases/rejected.rt`.

### Complete pinned compiler tree

At 4a7debafb the original JavaScript sample reached 1,436 stable
translations and one intentional rejection. Extending the audit to
the backend and proving directories found 70 failures among 3,483
additional files. For example, the write to a builder result at
`driver/src/passes/markers.rt:44` failed because the translator
inferred a borrowed lookup. The declaration of `counted_from`
in `driver/src/error.rt` returns an owned `Self`. The regression
tests in both engines exercise writes to owned and borrowed values.

At 8afc7deab the JavaScript audit of Rattle revision
`b49407d26f132d3c2dc5433d9f2c59a73d01c19c` covered 4,920 distinct
compiler modules, including the syntax sample. The listing command
links to the verified frontend, which the audit counts once. Following
`each_section` in `proving/statements/tests/check/src/cases.rt`,
six fixture files supply 287 independent crates. All 5,200 positive
inputs kept their declaration and comment order and translated to
stable output on the second pass. The negative fixture
`typeck/tests/cases/rejected.rt` produced the expected conversion
diagnostic for `x as bool` at line 49. Separate JavaScript readback
passed for 1,049 library files, 212 dialect files, 169 examples and
197 programs.

Run `UT_RUST=target/debug/universal-translator bash scripts/check-rattle-dialect.sh compiler`
to repeat the check with both engines. The strict CLI processes
batches of up to 32 sources and starts a new batch before adding
another source would exceed 512 KiB. It checks each program separately
and reports per-input errors. A missing result or changed second
pass fails the audit. Readback measures translation stability only.
It does not execute the programs or establish compiler equivalence.
