//! Round trips for constructs in the pinned Rattle compiler.
use super::stable;

#[test]
fn emits_generic_calls_on_qualified_trait_methods() {
    stable(
        r##"pub fn read<T, U>() { <T as Right>::with::<U>(); }"##,
        &["<T as Right>::with::<U>()"],
    );
}

#[test]
fn emits_const_arguments_after_qualified_array_methods() {
    stable(
        r##"pub fn size() -> usize { <[u8; 3] as Measure>::width::<7>() }"##,
        &["<[u8; 3] as Measure>::width::<7>()"],
    );
}

#[test]
fn keeps_multi_element_tuple_return_types_with_a_final_comma() {
    stable(
        r##"pub fn pair(x: T, y: U) -> (T, U,) ensures { true } { (x,y) }"##,
        &["-> (T, U)"],
    );
}

#[test]
fn preserves_trait_object_names_in_array_parameters() {
    stable(
        "pub fn each_pass(parents: [&dyn Parent; 2], flag: bool) -> u32 { 0 }",
        &["parents: [&dyn Parent; 2]"],
    );
    stable(
        "pub fn borrow(parents: &mut [&dyn Parent]) {}",
        &["parents: &mut [&dyn Parent]"],
    );
}

#[test]
fn preserves_array_arguments_with_wide_separated_extents() {
    stable(
        r##"pub fn as_slice(array: &[(); 5_000_000_000]) -> &[()] ensures { true } { array }"##,
        &["5000000000"],
    );
}

#[test]
fn converts_a_named_array_extent_to_usize() {
    stable(
        r##"struct Links { data: [u8; MAX_LINKS as usize] }"##,
        &["[u8; MAX_LINKS as usize]"],
    );
}

#[test]
fn retains_comments_before_constructor_fields() {
    stable(
        r##"impl Config { fn new(flag: bool) -> Config { Config {
 // stored flag
 flag,
 /* default size */ size: 0
} } }"##,
        &["// stored flag", "/* default size */"],
    );
}

#[test]
fn preserves_comments_before_intermediate_boolean_operators() {
    stable(
        r##"impl Choice { fn ok(&self) -> bool { self.ready
 // another condition
 && self.live && self.allowed } }"##,
        &["// another condition"],
    );
}

#[test]
fn keeps_higher_ranked_lifetimes_on_function_casts() {
    stable(
        r##"pub fn send() { call(copied as for<'b> fn(&'b u8) -> &'b u8); }"##,
        &["for<'b> fn("],
    );
}

#[test]
fn preserves_pinned_local_patterns_and_plain_variables_named_pin() {
    stable(
        r##"pub fn hold(value: u8) {
    let pin = value;
    let pin mut kept = pin;
    consume(&pin mut kept);
}
pub struct Rack;
impl Rack {
    pub fn store(self, value: u8) {
        let pin mut next = value;
        consume(&pin mut next);
    }
}"##,
        &[
            "let pin = value;",
            "let pin mut kept = pin;",
            "let pin mut next = value;",
        ],
    );
}

#[test]
fn separates_a_labelled_block_from_a_following_dereference() {
    stable(
        r##"fn put(target: &mut u8, value: u8) {
    'raw: { observe(value); }
    *target = value;
}
pub struct Lock;
impl Lock {
    pub fn check(&self) {
        'block: { self.read(); }
    }
}"##,
        &["'raw: {", "*target = value;", "'block: {", "self.read();"],
    );
}

#[test]
fn keeps_trailing_unit_calls_inside_a_guarded_method() {
    stable(
        r##"trait Step { fn step(&self); }
impl Step for u8 {
    fn step(&self) {
        if *self > 0 { stride(&(*self - 1)) }
    }
}"##,
        &["stride(&(*self - 1))"],
    );
}

#[test]
fn writes_through_a_projected_mutable_reference_after_a_move() {
    stable(
        r##"pub struct Task;
impl Task {
    pub fn take(mut number: u8) {
        let pair = (&mut number, String::new());
        drop(pair.1);
        *pair.0 = 1;
    }
}"##,
        &["*pair.0 = 1;"],
    );
}

#[test]
fn limits_tuple_write_permission_to_dereferencing_the_borrowed_element() {
    for target in ["*pair.1", "pair.0", "*pair.2"] {
        let code = format!(
            "impl Task {{ fn take(mut n: u8, m: u8) {{
            let pair = (&mut n, &m);
            {target} = 1;
        }} }}"
        );
        assert!(
            super::Translator::new()
                .translate_with(&code, "rattle", "rattle", super::Options::default())
                .is_err()
        );
    }
}

#[test]
fn allows_an_ordinary_rattle_function_named_echo_with_const_arguments() {
    stable(
        r##"pub fn call(x: u8) { echo::<2>(&x); }"##,
        &["echo::<2>(&x);"],
    );
}

#[test]
fn accepts_signed_integers_in_match_alternatives_and_range_bounds() {
    stable(
        r##"pub fn is_failure(x: isize) -> u8 {
    match x {
        -1 | -2 => 1,
        -4..=-3 => 2,
        _ => 0,
    }
}"##,
        &["-1 | -2", "-4..=-3"],
    );
}

#[test]
fn keeps_associated_constants_after_generic_arguments_in_aggregate_initializers() {
    stable(
        r##"pub const PAIR: (u8, u8) = NonZero::<u8>::PAIR;
pub const LIMITS: [usize; 2] = [NonZero::<usize>::MIN, NonZero::<usize>::MAX];"##,
        &[
            "NonZero::<u8>::PAIR",
            "NonZero::<usize>::MIN",
            "NonZero::<usize>::MAX",
        ],
    );
}

#[test]
fn keeps_tuple_storage_containing_branch_and_unsafe_block_expressions() {
    stable(
        r##"pub const BOTH: (u8, u8) = (1, if X { 1 } else { 2 });
pub static FLAGS: (Cell, Code) = (Cell::new(0), unsafe { Code::new(2) });"##,
        &["if X", "unsafe {", "Code::new(2)"],
    );
}

#[test]
fn ignores_unicode_escape_braces_when_choosing_the_constructor_grammar() {
    stable(
        r##"impl Peer {
    pub const fn local() -> Peer {
        Peer { marks: Some((['a'], 0xd800)) }
    }
}"##,
        &["0xd800"],
    );
}

#[test]
fn keeps_local_foreign_declarations_scoped_to_their_rattle_routine() {
    stable(
        r##"pub fn f() -> u8 {
    unsafe extern "Rattle" {
        #[total]
        safe fn never() -> !;
    }
    never()
}"##,
        &[
            "unsafe extern \"Rattle\" {",
            "safe fn never() -> !;",
            "never()",
        ],
    );
}

#[test]
fn parenthesizes_a_record_receiver_in_an_if_let_condition() {
    stable(
        r##"pub fn read(test: u8) -> u8 {
    if let Way::When { test: other } = (Way::When { test }).not() {
        return other;
    }
    0
}"##,
        &["(Way::When { test }).not()"],
    );
}

#[test]
fn keeps_casts_to_types_imported_from_a_group() {
    stable(
        r##"use mir::{FunctionRef, Local, Statement};
pub fn number(n: usize) -> Local requires { n < 32 } { n as Local }"##,
        &["n as Local"],
    );
}

#[test]
fn keeps_casts_to_the_local_name_of_a_renamed_import() {
    stable(
        r##"use mir::Local as Index;
fn number(n: usize) -> Index { n as Index }"##,
        &["n as Index"],
    );
}

#[test]
fn unresolved_imports_do_not_allow_arbitrary_casts() {
    let t = universal_translator::Translator::new();
    for clause in [
        "use mir::{Local as Renamed, Other};",
        "use mir::*;",
        "mod hidden { use mir::Local; }",
        "// use mir::Local;",
    ] {
        let source = format!(
            "{clause}\npub fn number(n: usize) -> usize requires {{ n < 32 }} {{ n as Local }}"
        );
        assert!(t.to_meta(&source, "rattle").is_err(), "{clause}");
    }
}

#[test]
fn keeps_mutable_owned_values_returned_by_builder_methods() {
    stable(
        r##"impl Report { fn record(&self) { let mut result = Failure::new(self.span).counted_from(self.start); result.bodies = self.bodies.clone(); } }"##,
        &[
            "let mut result = Failure::new(self.span).counted_from(self.start);",
            "result.bodies = self.bodies.clone();",
        ],
    );
}

#[test]
fn prover_imports_keep_module_and_impl_scope() {
    let code = r#"mod low {
    ghost { from A use Fits };
    impl Row {
        ghost { from B {1} use Fits };
        member!(first);
        member!(second);
    }
    fn good(n: u8) requires { Fits n } {}
}"#;
    stable(
        code,
        &[
            "ghost { from A use Fits };",
            "ghost { from B {1} use Fits };",
            "member!(first);",
            "member!(second);",
            "requires { Fits n }",
        ],
    );
    let t = super::Translator::new();
    let tree = t.to_meta(code, "rattle").unwrap();
    let rattle = tree.node("rattle").unwrap();
    assert!(rattle.nodes("ghosts").is_empty());
    let members = rattle.nodes("structures")[0].nodes("members");
    assert_eq!(members[0].str("term"), Some("from A use Fits"));
    let associated = members[1].nodes("members");
    assert_eq!(associated[0].str("term"), Some("from B {1} use Fits"));
    assert_eq!(associated[1].kind, "RattleMacroItem");
    assert_eq!(associated[2].kind, "RattleMacroItem");
    for invalid in ["ghost {};", "ghost { use A }", "member!(broken;"] {
        assert!(
            t.to_meta(&format!("mod m {{ {invalid} }}"), "rattle")
                .is_err()
        );
    }
}

#[test]
fn prover_nested_functions_keep_their_qualifiers() {
    for qualifier in ["async", "const", "unsafe"] {
        let name = format!("{qualifier} fn one() -> u8");
        stable(&format!("fn outer() {{ {name} {{ 1 }} }}"), &[&name]);
    }
}

#[test]
fn prover_lowercase_record_shorthand() {
    stable(
        "struct row { item: u8 }
fn row(item: u8) -> row ensures { result.item ≡ item } { row { item } }
fn choose(ok: bool) -> u8 { if ok { 1 } else { 0 } }",
        &[
            "\n    row { item }\n}",
            "if ok {\n        1\n    } else {\n        0\n    }",
        ],
    );
}

#[test]
fn native_tail_blocks_preserve_return_goals_and_local_slots() {
    stable(
        "fn select(ok: bool) -> u8 ensures { result ≤ 2 } {
    if ok { 1 } else if ready() { return 2; } else { 0 }
}
fn read(p: *const u8) -> u8 ensures { result ≤ 255 } {
    unsafe { let x = *p; x }
}",
        &[
            "if ok {\n        1\n    } else if ready() {\n        return 2;",
            "else {\n        0\n    }",
            "{\n    unsafe {\n        let x = *p;\n        x\n    }\n}",
        ],
    );
}

#[test]
fn native_slice_coercions_keep_the_proved_return_place() {
    stable(
        "pub const fn from_ref<T>(item: &T) -> &[T]
    ensures { result.now ≡ [ item.now ] }
{
    RefSlice { start: unsafe { intrinsics::retype(item) }, len: 1 }
}
pub const fn from_mut<T>(item: &mut T) -> &mut [T]
    ensures before { result.old ≡ [ item.old ] }
    ensures after { result.new ≡ [ item.new ] }
{
    array_of_one(item)
}",
        &[
            "{\n    RefSlice { start: unsafe {",
            "{\n    array_of_one(item)\n}",
        ],
    );
}

#[test]
fn const_parameter_defaults_and_array_shifts() {
    stable(
        "struct Clock<const HOURS: u32 = 12>(u32);
type Board<const ROWS: usize = { 2 * 4 }, const COLS: usize = ROWS> = [[u8; COLS]; ROWS];",
        &[
            "const HOURS: u32 = 12",
            "const ROWS: usize = { 2 * 4 }",
            "const COLS: usize = ROWS",
        ],
    );
    for length in ["16 << 20", "32 >> 1"] {
        let header = format!("pub fn keep(x: Box<[u8; {length}]>) -> Box<[u8; {length}]>");
        stable(&format!("{header} {{ x }}"), &[&header]);
    }
}

#[test]
fn strict_mixed_sign_discard() {
    let statement = "let _ = u8::MAX.strict_add_signed(1);";
    stable(&format!("fn main() {{ {statement} }}"), &[statement]);
}

#[test]
fn preserves_preamble_type_macros_and_associated_bindings() {
    stable(
        "\u{feff}#!/usr/bin/env run \"/*\n// header\n\ntype List = [u8; count!()];
fn check(f: &dyn Family<Of<u8> = u8>) {}",
        &[
            "\u{feff}#!/usr/bin/env run \"/*\n// header\n\n",
            "[u8; count!()]",
            "Family<Of<u8> = u8>",
        ],
    );
}

#[test]
fn async_closures_finalizers_and_numbered_fields() {
    stable(
        "#![dialect(Rust)]
struct Pair(u8, u8);
fn run(p: Pair) {
    let Pair { 0: x, 1: y } = p;
    let f = async move |n: u8| n;
    do { work(); } finally { done(); }
    let _ = Pair { 1: x, 0: y };
}",
        &[
            "Pair { 0: x, 1: y }",
            "Pair { 1: x, 0: y }",
            "async move |n: u8| n",
            "do {",
            "} finally {",
            "done();",
        ],
    );
}

#[test]
fn pinned_receiver_mutability() {
    let code = "impl Counter { fn step(self: Pin<&mut Self>) { self.0 = 1; } }";
    stable(code, &["self.0 = 1;"]);
    let shared = code.replace("&mut", "&");
    let error = universal_translator::Translator::new()
        .to_meta(&shared, "rattle")
        .unwrap_err();
    assert!(error.to_string().contains("mutable receiver"), "{error}");
}

#[test]
fn assigned_and_empty_crate_attributes() {
    stable(
        "#![edition = \"2026\"]\n#![targets()]\nfn main() -> u8 { 0 }",
        &["#![edition = \"2026\"]\n#![targets()]"],
    );
    let translator = universal_translator::Translator::new();
    for bad in ["#![edition = 2026]", "#![targets(,)]"] {
        assert!(
            translator
                .to_meta(&format!("{bad}\nfn main() {{}}"), "rattle")
                .is_err()
        );
    }
}

#[test]
fn macro_patterns() {
    for (code, marker) in [
        ("fn f(bind!(): u8) {}", "bind!(): u8"),
        ("fn f(n: u8) { let bind!() = n; }", "let bind!()"),
        (
            "fn f(pair: (u8, u8)) { let (rest!(), last) = pair; }",
            "(rest!(), last)",
        ),
        (
            "fn f(n: u8) -> u8 { match n { pat!() => 1, _ => 0 } }",
            "pat!() => 1",
        ),
    ] {
        stable(&format!("#![dialect(Rust)]\n{code}"), &[marker]);
    }
}

#[test]
fn macro_arguments_are_not_local_proofs_or_bindings() {
    stable(
        "fn run() { ignore! { let x = 2; prove! { true }; } let y = 3; prove! { True }; }",
        &[
            "ignore!{ let x = 2; prove! { true }; }",
            "let y = 3;",
            "prove! { True };",
        ],
    );
}

#[test]
fn preserves_shift_assignments_in_a_method_with_a_precondition() {
    let code = "struct Bits { value: u8 } impl Bits { fn step(&mut self, n: u8) requires { True } { self.value <<= n; self.value >>= n; } }";
    stable(
        code,
        &[
            "requires { True }",
            "self.value <<= n;\n        self.value >>= n;",
        ],
    );
    for invalid in [
        code.replace("&mut self", "&self"),
        code.replace("<<=", "< <="),
        code.replace(">>=", ">> ="),
    ] {
        assert!(
            super::Translator::new()
                .translate_with(&invalid, "rattle", "rattle", super::Options::default())
                .is_err()
        );
    }
}

#[test]
fn checks_direct_writes_through_shared_receivers_with_inline_proofs() {
    for update in [
        "self.value <<= n",
        "self.0 = n",
        "self.bytes[0] = n",
        "(self.a, self.b) = (n, n)",
    ] {
        let code = format!(
            "impl Bits {{ fn step(&self, n: u8) {{ prove! {{ True }}; if true {{ {update}; }} }} }}"
        );
        let error = super::Translator::new()
            .translate_with(&code, "rattle", "rattle", super::Options::default())
            .unwrap_err();
        assert!(
            error.to_string().contains("mutable receiver place"),
            "{error}"
        );
        stable(&code.replace("&self", "&mut self"), &[update]);
    }
    for receiver in ["self: &Self", "self: Pin<&Self>"] {
        let code =
            format!("impl Bits {{ fn step({receiver}) {{ prove! {{ True }}; self.value = 1; }} }}");
        let error = super::Translator::new()
            .to_meta(&code, "rattle")
            .unwrap_err();
        assert!(
            error.to_string().contains("mutable receiver place"),
            "{error}"
        );
        stable(&code.replace("&Self", "&mut Self"), &["self.value = 1;"]);
    }
    stable(
        "impl Bits { fn copy(&self, out: &mut u8) { prove! { True }; *out = self.value; } }",
        &["*out = self.value;"],
    );
}

#[test]
fn rejects_comments_alone_in_clauses_invariants_and_inline_proof_goals() {
    let translator = super::Translator::new();
    for code in [
        "fn f(x: i64) -> i64 ensures { /* no claim */ } { x }",
        "struct Data { x: u8, ghost proof: { {- } -} -- missing\n } }",
        "fn f(x: i64) -> i64 { prove! { -- missing\n }; x }",
        "impl Data { fn check(&self) { prove! { {- missing -} }; } }",
    ] {
        let error = translator.to_meta(code, "rattle").unwrap_err().to_string();
        assert!(error.contains("empty AnTT proposition"), "{code}: {error}");
    }
    let clause = "ensures { {- } -} result ≡ x }";
    stable(&format!("fn f(x: i64) -> i64 {clause} {{ x }}"), &[clause]);
}

#[test]
fn nested_rattle_comments_around_declarations_and_executable_bodies() {
    let note = "/* outer /* λ */ } /* inner */ end */";
    let translator = super::Translator::new();
    let out = translator
        .translate_with(note, "rattle", "rattle", super::Options::default())
        .unwrap();
    assert_eq!(out.trim(), note);
    for code in [
        format!("{note} pub struct Data {{ x: u8 }}"),
        format!("pub struct Data {{ x: u8 }} {note}"),
        format!("fn f(x: i64) -> i64 ensures {{ result ≡ x }} {{ {note} x }}"),
    ] {
        stable(&code, &[note]);
    }
    let error = translator
        .to_meta("/* open /* inner */ pub struct Data { x: u8 }", "rattle")
        .unwrap_err();
    assert!(error.to_string().contains("unclosed block comment"));
}

#[test]
fn nested_antt_comments_and_quoted_delimiters() {
    let note = "{- λ {- nested -} } -}";
    let clause = format!("ensures {{\n    -- }}\n    {note} result ≡ x\n}}");
    stable(&format!("fn f(x: i64) -> i64 {clause} {{ x }}"), &[&clause]);
    for code in [
        format!("impl Data {{ ghost value = {{ {note} x }}; }}"),
        format!("trait A {{ ghost value: {{ Nat }} = {{ {note} x }}; }}"),
    ] {
        stable(&code, &[note]);
    }
    for term in [
        format!("{note} x"),
        "\"{-\" ≡ «}»".to_owned(),
        "x--y ≡ x".to_owned(),
    ] {
        let proof = format!("prove! {{ {term} }};");
        stable(
            &format!("impl Data {{ fn f(&self) {{ {proof} }} }}"),
            &[&proof],
        );
    }
    let translator = super::Translator::new();
    for code in [
        format!("fn f(x: i64) -> i64 ensures {{ {note} }} {{ x }}"),
        format!("fn f(x: i64) -> i64 {{ prove! {{ {note} }}; x }}"),
        format!("struct Data {{ x: u8, ghost proof: {{ {note} }} }}"),
    ] {
        let error = translator.to_meta(&code, "rattle").unwrap_err();
        assert!(error.to_string().contains("empty AnTT proposition"));
    }
    let error = translator
        .to_meta("fn f() requires { {- open {- closed -} } {}", "rattle")
        .unwrap_err();
    assert!(error.to_string().contains("unclosed block comment"));
}

#[test]
fn preserves_entry_aliases_and_never_results() {
    for (src, signature) in [
        ("type Status = u8; fn main() -> Status { 7 }", "Status"),
        ("type A = B; type B = u8; fn main() -> A { 0 }", "A"),
        ("fn main() -> ! { abort() }", "!"),
    ] {
        stable(src, &[&format!("fn main() -> {signature}")]);
    }
    let t = super::Translator::new();
    let error = t
        .translate(
            "fn main() -> ! { abort() }",
            "rattle",
            "rust",
            universal_translator::Mode::default(),
        )
        .unwrap_err();
    assert!(error.to_string().contains("cannot preserve"));
    assert!(
        t.to_meta(
            "type ExitCode = ExitCode; fn main() -> ExitCode { 7 }",
            "rattle"
        )
        .is_err()
    );
    for definitions in [
        "type Status = i64;",
        "type Status = Other; type Other = Status;",
        "mod nested { type Status = u8; }",
        "use another::Status;",
    ] {
        let src = format!("{definitions} fn main() -> Status {{ 7 }}");
        let error = t.to_meta(&src, "rattle").unwrap_err();
        assert!(error.to_string().contains("main must return u8"));
    }
}

#[test]
fn checks_impl_receiver_permissions_and_trailing_assignments() {
    let src = "impl Bump for &mut u8 { fn step(self) -> u8 { *self += 1; *self } }";
    stable(src, &["fn step(self) -> u8", "*self += 1;"]);
    let setter = "impl Item { fn set(&mut self, x: u8) { self.key = x } }";
    stable(setter, &["self.key = x;"]);
    let t = super::Translator::new();
    for invalid in [
        src.replace("&mut u8", "&u8"),
        src.replace("&mut u8", "u8"),
        src.replace("*self += 1", "self = 1"),
        src.replace("step(self)", "step(&self)"),
        "impl Set for &u8 { fn step(self) { prove! { True }; *self = 1; } }".to_string(),
        "impl Set for &u8 { fn step(mut self) { *self = 1; } }".to_string(),
        "impl Set for &[u8] { fn step(self) { self[0] = 1; } }".to_string(),
        setter.replace("&mut self", "&self"),
        setter.replace("x: u8)", "x: u8) -> u8"),
        setter.replace("= x }", "= x self.key = 1 }"),
    ] {
        assert!(t.to_meta(&invalid, "rattle").is_err(), "{invalid}");
    }
}

#[test]
fn preserves_native_closure_types_names_and_pointer_parameters() {
    stable(
        "fn keep() { let mut slot = None; slot = Some(move || { let _held = slot; }); }",
        &["Some(move || {"],
    );
    stable(
        "async fn pick<T>() -> fn(T,) -> T { |it| it }",
        &["-> fn(T) -> T"],
    );
    stable(
        "fn keepID_5(inputID: u8) -> u8 ensures { result ≡ inputID } { inputID } fn run() -> u8 { keepID_5(1) }",
        &[
            "fn keepID_5(inputID: u8)",
            "keepID_5(1)",
            "\n    inputID\n}",
        ],
    );
}

#[test]
fn preserves_local_use_mutable_parameters_and_labeled_constants() {
    stable(
        r#"const CODE: u8 = 'done: { break 'done 7 };
mod demo { fn go() { use m::{foo, bar}; foo(); } }
fn show(name: String, mut text: String) -> String {
    let lent = &mut text;
    format!("{} {}", name, lent)
}"#,
        &[
            "break 'done 7;",
            "fn go() {\n        use m::{foo, bar};",
            "name: String, mut text: String",
            "let lent = &mut text;",
        ],
    );
}

#[test]
fn reads_open_iterator_bounds_and_impl_levels() {
    for range in ["..3", "..=3", "2..", "..", "2..5"] {
        let header = format!("for _ in {range} {{");
        stable(&format!("fn go() {{ {header} break; }} }}"), &[&header]);
    }
    let t = super::Translator::new();
    assert!(t.to_meta("fn go() { for _ in ..= {} }", "rattle").is_err());
    let src = "impl<level m> Held<m> { fn check<level n>() where n >= m {} }";
    stable(src, &["n >= m,"]);
    assert!(
        t.to_meta(&src.replace("impl<level m> Held<m>", "impl Held"), "rattle")
            .is_err()
    );
}
