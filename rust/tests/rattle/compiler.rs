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
