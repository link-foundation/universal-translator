//! Configuration attributes in native Rattle programs.
use universal_translator::{Options, Translator};

#[test]
fn rattle_fields_preserve_attributes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub struct Row { #[cfg(any())] pub missing: Unknown, id: u8 }
struct Pair(#[cfg(unix)] pub u8, u32);
enum Entry { #[cfg(feature = "enabled")] A, B(#[cfg(any())] usize), C { #[allow(dead_code)] x: u8 } }"##,
    );
    assert!(out.contains("#[cfg(any())] pub missing: Unknown"), "{out}");
    assert!(out.contains("#[cfg(unix)] pub u8"), "{out}");
    assert!(out.contains("#[cfg(feature = \"enabled\")] A"), "{out}");
    assert!(out.contains("B(#[cfg(any())] usize)"), "{out}");
    assert!(out.contains("#[allow(dead_code)] x: u8"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_type_parameters_preserve_attributes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub struct Pair<#[cfg(windows)] A, B>(#[cfg(windows)] pub A, pub B);
trait Model<#[allow(unused)] T> { fn read<#[cfg(unix)] const N: usize>(&self); }"##,
    );
    assert!(out.contains("<#[cfg(windows)] A, B>"), "{out}");
    assert!(out.contains("<#[allow(unused)] T>"), "{out}");
    assert!(out.contains("<#[cfg(unix)] const N: usize>"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_native_cfg_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#![cfg_attr(not(feature = "std"), no_std)]
pub const NAMED: bool = cfg!(feature = "loud");
pub const ENABLED: bool = cfg!(all(debug_assertions, not(test)));
mod sides { #![cfg(not(windows))] pub const N: u8 = 3; }"##,
    );
    assert!(
        out.contains("#![cfg_attr(not(feature = \"std\"), no_std)]"),
        "{out}"
    );
    assert!(out.contains("cfg!(feature = \"loud\")"), "{out}");
    assert!(
        out.contains("cfg!(all(debug_assertions, not(test)))"),
        "{out}"
    );
    assert!(out.contains("#![cfg(not(windows))]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn conditional_routine_attributes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[cfg(debug_assertions)] pub fn mode() -> u8 { 1 }
#[cfg(not(debug_assertions))] pub fn mode() -> u8 { 0 }"##,
    );
    assert!(
        out.contains("#[cfg(debug_assertions)] pub fn mode()"),
        "{out}"
    );
    assert!(
        out.contains("#[cfg(not(debug_assertions))] pub fn mode()"),
        "{out}"
    );
    assert!(out.contains("\n    1\n}"), "{out}");
    assert!(out.contains("\n    0\n}"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn documented_external_modules() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub struct Sample;
// Optional module
pub mod optional;
pub type Data = u8;"##,
    );
    assert!(
        out.contains("// Optional module\npub mod optional;"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_enum_discriminants() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[repr(i16)] enum Choice { Off = -2, Half = 2 + 3, High(u8) = 9, Other { x: i32 } = 10 }"##,
    );
    assert!(out.contains("Off = -2"), "{out}");
    assert!(out.contains("Half = 2 + 3"), "{out}");
    assert!(out.contains("High(u8) = 9"), "{out}");
    assert!(out.contains("Other { x: i32 } = 10"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_expr_macro_tree() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"macro_rules! pick { ($($v:tt)*) => { 7 }; } fn main() { let a = pick![~ < -]; let b = pick!(#[cfg(all())] r#gen word); assert_eq!(a,b); }"##,
    );
    assert!(out.contains("pick![~ < -]"), "{out}");
    assert!(out.contains("pick!(#[cfg(all())] r#gen word)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_format_width() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() { let s = format!("{:width$}", 1, width = 3); assert_eq!(s, "  1"); }"##,
    );
    assert!(
        out.contains("format!(\"{:width$}\", 1, width = 3)"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn namespaced_rattle_crate_attributes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#![formatter::skip::macros(pair)]
fn main() {}"##,
    );
    assert!(out.contains("#![formatter::skip::macros(pair)]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_nested_projections() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn gather<P: Crop>() -> Option<<P as Crop>::Seed> { collect::<Option<<P as Crop>::Seed>>() }"##,
    );
    assert!(out.contains("Option<<P as Crop>::Seed>"), "{out}");
    assert!(
        out.contains("collect::<Option<<P as Crop>::Seed>>()"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_constant_array_lengths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Sides([u8; count(&[SQUARE, SQUARE])]); struct Bytes([u8; len("xy")]);"##,
    );
    assert!(out.contains("[u8; count(&[SQUARE, SQUARE])]"), "{out}");
    assert!(out.contains("[u8; len(\"xy\")]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_bytes_in_constants() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"const LABEL: &CStr = c"é"; const HEAD: u8 = b'X'; static TEXT: &[u8] = br#"a\b"#;"##,
    );
    assert!(out.contains("c\"\\xc3\\xa9\""), "{out}");
    assert!(out.contains("b'X'"), "{out}");
    assert!(out.contains("b\"a\\\\b\""), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_attributed_statements() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() {
    #[formatter::skip]
    let point = 2;
    match point { #[cfg(unix)] 2 => {} _ => unreachable!(), }
}"##,
    );
    assert!(out.contains("#[formatter::skip]"), "{out}");
    assert!(out.contains("#[cfg(unix)] 2 =>"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_conditional_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn width(#[cfg(windows)] unused: bool, n: u8) -> u8 { n }
fn main() { let n = width(#[cfg(windows)] true, 1); let list = [n, #[cfg(unix)] 2]; }"##,
    );
    assert!(out.contains("#[cfg(windows)] unused: bool"), "{out}");
    assert!(out.contains("#[cfg(windows)] true"), "{out}");
    assert!(out.contains("#[cfg(unix)] 2"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_configuration_in_functions() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"fn main() { let loud = cfg!(feature = "loud"); }"##);
    assert!(out.contains("cfg!(feature = \"loud\")"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_attributed_tail_blocks() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn width() -> u8 {
    #[cfg(unix)] { 1 }
    #[cfg(windows)] { 2 }
}"##,
    );
    assert!(out.contains("1\n    }\n    #[cfg(windows)]"), "{out}");
    assert!(out.contains("2\n    }\n}"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_field_and_macro_shadowing() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct State { ghost: bool, requires: u8 } macro_rules! matches { () => { 40 }; } fn get(s: State) -> u8 { if s.ghost { matches!() } else { s.requires } }"##,
    );
    assert!(out.contains("ghost: bool"), "{out}");
    assert!(out.contains("matches!()"), "{out}");
    assert!(out.contains("s.requires"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_block_operands() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"mod scale { pub fn run(requires: u8) -> u8 { let scale = |ghost: u8| requires * { ghost }; scale(3) } }"##,
    );
    assert!(out.contains("requires *"), "{out}");
    assert!(out.contains("ghost: u8"), "{out}");
    assert!(out.contains("scale(3)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_qualified_macro_invocations() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() { let x = shelf::inner::need!(requires ghost as u8); assert_eq!(x, 8); }"##,
    );
    assert!(
        out.contains("shelf::inner::need!(requires ghost as u8)"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_external_crates() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[macro_use(count)] extern crate shelf as library; mod local { pub extern crate self as local_lib; } fn main() { count!(a b); }"##,
    );
    assert!(out.contains("#[macro_use(count)]"), "{out}");
    assert!(out.contains("extern crate shelf as library;"), "{out}");
    assert!(out.contains("pub extern crate self as local_lib;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_macro_visibility_order() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[macro_use(count)] extern crate shelf; mod parts; fn main() { assert!(matches!(1, 1)); } macro_rules! matches { () => { 40 }; } fn check() -> u8 { matches!() }"##,
    );
    assert!(out.contains("extern crate shelf;\nmod parts;"), "{out}");
    assert!(out.contains("}\nmacro_rules! matches"), "{out}");
    assert!(out.contains("}\nfn check()"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_local_items() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() { const N: usize = 3; #[derive(Debug)] struct Tag(u8); impl Tag { fn get(&self) -> u8 { self.0 } } fn id<T>(x: T) -> T { x } mod local { pub fn get() -> u8 { 3 } } let value = id(Tag(3)); assert_eq!(value.get(), local::get()); }"##,
    );
    assert!(out.contains("const N: usize = 3;"), "{out}");
    assert!(out.contains("#[derive(Debug)]"), "{out}");
    assert!(out.contains("struct Tag(u8);"), "{out}");
    assert!(out.contains("impl Tag"), "{out}");
    assert!(out.contains("fn id<T>(x: T) -> T"), "{out}");
    assert!(out.contains("mod local"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_empty_generic_argument_list() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"fn check() { let value = Some(1).map::<>(|it| it + 1); }"##);
    assert!(out.contains(".map::<>("), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_tuple_iteration_references() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn visit(entries: [(&u8, &u8); 2]) { for (&key, &value) in entries { assert!(key != value); } }"##,
    );
    assert!(out.contains("for (&key, &value) in entries"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_local_macro_rules() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn check() { macro_rules! next { ($value:expr) => { $value + 1 }; } let result = next!(4); }"##,
    );
    assert!(out.contains("macro_rules! next"), "{out}");
    assert!(out.contains("($value:expr)"), "{out}");
    assert!(out.contains("next!(4)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn constant_block_items_and_discriminants() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Book;
const _: () = { impl Book { pub fn pages(&self) -> u8 { 3 } } };
enum Size { Large = { let n: u8 = 3; n as isize }, }"##,
    );
    assert!(out.contains("const _: () = {"), "{out}");
    assert!(out.contains("impl Book {"), "{out}");
    assert!(out.contains("pub fn pages"), "{out}");
    assert!(out.contains("Large = {"), "{out}");
    assert!(out.contains("let n: u8 = 3;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn array_lengths_and_const_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"const PAIR: [u8; { let _: &dyn Base = &A(1) as &dyn Both; 2 }] = [1, 2];
fn check() { let n = given::<{ let _: &dyn Base = &A(1) as &dyn Both; 5 }>(); }"##,
    );
    assert!(out.contains("[u8; {"), "{out}");
    assert!(out.contains("let _: &dyn Base ="), "{out}");
    assert!(out.contains("given::<{"), "{out}");
    assert!(out.contains("5 }>"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn mixed_captured_display_fields() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() { let five = given::<5>(); println!("{} {five}", data.len()); println!("{five} {}", data.len()); }"##,
    );
    assert!(out.contains("\"{} {}\", data.len(), five"), "{out}");
    assert!(
        out.contains("\"{five} {}\", data.len(), five = five"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn qualified_trait_object_calls() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl dyn Thing { fn cast<T>(&self) -> Option<&T> { <dyn Any>::downcast_ref(self.as_any()) } }"##,
    );
    assert!(
        out.contains("<dyn Any>::downcast_ref(self.as_any())"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn constant_array_item_blocks() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate(r##"const PAIR: [u8; 2] = [{ const N: u8 = 3; N }, { const N: u8 = 4; N }];"##);
    assert!(out.contains("const N: u8 = 3;"), "{out}");
    assert!(out.contains("const N: u8 = 4;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_level_parameters() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"trait Slot<level l> logic l { fn take<level m>(&self) -> u8 logic m; } fn check<level l>(x: i64) -> i64 where l >= 1, logic l ensures { result ≡ x } { x }"##,
    );
    assert!(out.contains("level l"), "{out}");
    assert!(out.contains("level m"), "{out}");
    assert!(out.contains("logic m"), "{out}");
    assert!(out.contains("l >= 1"), "{out}");
    assert!(out.contains("logic l"), "{out}");
    assert!(out.contains("result ≡ x"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_pattern_method_locals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Pair(u8, u8); impl Pair { fn first(self) -> u8 { let Pair(a, b) = self; let (x, _) = (a, b); x } }"##,
    );
    assert!(out.contains("Pair(a, b)"), "{out}");
    assert!(out.contains("(x, _)"), "{out}");
    assert!(out.contains("(a, b)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_associated_ghost_defaults() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"trait Clone { ghost exact: { Type 0 } = { None }; ghost ok: { Self → Type 0 } = { λ _. ⊤ }; }"##,
    );
    assert!(out.contains("exact: { Type 0 } = { None };"), "{out}");
    assert!(out.contains("ok: { Self → Type 0 } = { λ _. ⊤ };"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_ghost_names() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Hash for Item { ghost hash = { specs.hash.text }; fn hash(&self) -> u8 { 7 } }"##,
    );
    assert!(out.contains("ghost hash = { specs.hash.text };"), "{out}");
    assert!(out.contains("fn hash(&self)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_compiler_declarations() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[intrinsic = "size_of"] pub fn size_of<T>() -> usize; unsafe impl Drop for Unit { const fn drop(&mut self); fn finish(self) spec defaults { tt }; }"##,
    );
    assert!(out.contains("size_of<T>() -> usize;"), "{out}");
    assert!(out.contains("const fn drop(&mut self);"), "{out}");
    assert!(out.contains("spec defaults { tt };"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_final_safe_modifiers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"trait Copy { #[inline] final fn copy(self) -> Self { self } } pub safe fn alloc(size: usize) -> usize;"##,
    );
    assert!(
        out.contains("#[inline] final fn copy(self) -> Self"),
        "{out}"
    );
    assert!(
        out.contains("pub safe fn alloc(size: usize) -> usize;"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_string_from_readback() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn quoted(text: &str) -> String { let mut quoted = String::from('"'); quoted.push_str(text); quoted.push('"'); quoted }"##,
    );
    assert!(out.contains("String::from("), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_documented_reexports() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub mod vec;
/// For collections.
pub use vec::gap::Gap;"##,
    );
    assert!(
        out.contains("/// For collections.\npub use vec::gap::Gap;"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_scoped_import_comments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"// License
use shelf::prelude::*;
macro_rules! opened { () => {} }"##,
    );
    assert!(out.contains("// License\nuse shelf::prelude::*;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_multiline_proof_boundaries() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn identity(x: i64) -> i64 {
    let y = x;
    prove! {
        y ≡ x
        × x ≡ x
    };
    prove! { x ≡ y };
    y
}"##,
    );
    assert!(
        out.contains("prove! {\n        y ≡ x\n        × x ≡ x\n    };"),
        "{out}"
    );
    assert!(out.contains("prove! { x ≡ y };"), "{out}");
    assert!(out.contains("\n    y\n}"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_never_type() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[intrinsic] pub fn heap_overflow() -> !;
type Abort = fn() -> !;
type Never = !;"##,
    );
    assert!(out.contains("pub fn heap_overflow() -> !;"), "{out}");
    assert!(out.contains("fn() -> !"), "{out}");
    assert!(out.contains("type Never = !;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_branch_constructors() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Bucket {
  fn from_parts(data: usize, table: usize) -> Self {
    Self { data: unsafe { retype(data) }, table }
  }
  fn checked(slots: Slots) -> Bucket {
    if slots.capacity() == 0 { abort(); }
    Bucket { slots }
  }
}"##,
    );
    assert!(out.contains("data: unsafe {"), "{out}");
    assert!(out.contains("retype(data)"), "{out}");
    assert!(out.contains("if slots.capacity() == 0 {"), "{out}");
    assert!(out.contains("Bucket { slots }"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_native_method_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Set {
    fn ready(&self) -> bool { matches!(self.value, Some(x) if x > 0) }
    fn find(&self) -> bool { self.items.any(&|x: &u8| *x > 0) }
    fn slot(&mut self) -> *mut u8 { &raw mut self.byte }
}"##,
    );
    assert!(
        out.contains("matches!(self.value, Some(x) if x > 0)"),
        "{out}"
    );
    assert!(out.contains("|x: &u8|"), "{out}");
    assert!(out.contains("&raw mut self.byte"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_generic_method_paths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl<T> Bucket<T> {
    fn clone(&self) -> Bucket<T> { Bucket::<T>::from(self.as_ref()) }
    fn draw(&self) { <T as Draw>::draw(&self.0); }
}"##,
    );
    assert!(out.contains("Bucket::<T>::from(self.as_ref())"), "{out}");
    assert!(out.contains("<T as Draw>::draw(&self.0)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_condition_constants() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn state(seen: u8, item: u8) -> u8 {
    let next = if seen == NEW { RUNNING } else { AWAITED };
    if valid(Entry { item }) && next != NEW { return next; }
    AWAITED
}"##,
    );
    assert!(out.contains("if seen == NEW {"), "{out}");
    assert!(out.contains("valid(Entry { item })"), "{out}");
    assert!(out.contains("next != NEW {"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_return_match_arms() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn start_sum(input: Option<i32>) -> Option<Option<i32>> {
 match input { Some(start) => return Some(Some(start)), None => return None, }
}
fn stop(input: bool) {
 'outer: loop { match input { true => break 'outer, false => return, } }
}"##,
    );
    assert!(out.contains("return Some(Some(start))"), "{out}");
    assert!(out.contains("return None"), "{out}");
    assert!(out.contains("break 'outer"), "{out}");
    assert!(out.contains("false => return"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_closure_proof_terms() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn extend(elements: Vec<u32>) {
    replace(move |values: Vec<u32>| -> Vec<u32>
        requires { values ≡ elements }
        ensures grows { (result ≡ values ++ elements) ⊎ (result ≡ values) }
        ensures* { (x : {Type 0}) → x ≡ x }
        { with_copies(values, elements) });
    inspect(|flag| ensures(flag));
}"##,
    );
    assert!(out.contains("requires { values ≡ elements }"), "{out}");
    assert!(
        out.contains("ensures grows { (result ≡ values ++ elements) ⊎ (result ≡ values) }"),
        "{out}"
    );
    assert!(out.contains("ensures* { (x : {Type 0}) → x ≡ x }"), "{out}");
    assert!(out.contains("ensures(flag)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_unsafe_assignment() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl<T> Vec<T> {
 unsafe fn set_len(&mut self, len: usize) {
    let header = self as *mut Vec<T> as *mut Header<T>;
    unsafe { (*header).len = len };
 }
}
impl Drop for Guard {
 fn drop(&mut self) { let borrow = self.borrow; unsafe { *borrow = *borrow - 1 }; }
}"##,
    );
    assert!(out.contains("unsafe {"), "{out}");
    assert!(out.contains("(*header).len = len"), "{out}");
    assert!(out.contains("*borrow = *borrow - 1"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_borrowed_records() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"const PARTS: &Parts = &Parts { reciprocals: [1.5, 1.25] };
impl Message {
 fn default() -> &'static Message { &Message { kind: ErrorKind::WriteZero, text: "empty" } }
}"##,
    );
    assert!(out.contains("&Parts {"), "{out}");
    assert!(out.contains("[1.5, 1.25]"), "{out}");
    assert!(out.contains("&Message {"), "{out}");
    assert!(out.contains("ErrorKind::WriteZero"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_borrowed_places() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Counter { fn advance(&mut self, n: usize) { if n == 0 { return; } let position = &mut self.pos; *position += n; } }"##,
    );
    assert!(out.contains("return;"), "{out}");
    assert!(out.contains("&mut self.pos"), "{out}");
    assert!(out.contains("*position += n;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_impl_ghost_declaration() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl<T: Integer> Model for NonZero<T> {
  ghost Value = { T };
  ghost given: { T-Inner → T } = { T-Integer.number };
  ghost allows: { specs.fs.Ends → Type l };
}"##,
    );
    assert!(out.contains("ghost Value = { T };"), "{out}");
    assert!(
        out.contains("ghost given: { T-Inner → T } = { T-Integer.number };"),
        "{out}"
    );
    assert!(
        out.contains("ghost allows: { specs.fs.Ends → Type l };"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn thread_local_static_declarations() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#[thread_local] static TOP: Top; #[thread_local(uses(heap::ENDING))] static LATE: ThreadLocal<Late>;"##,
    );
    assert!(out.contains("#[thread_local] static TOP: Top;"), "{out}");
    assert!(out.contains("static LATE: ThreadLocal<Late>;"), "{out}");
    assert!(t.to_meta("const N: usize;", "rattle").is_err());
    assert_eq!(translate(&out), out);
}

#[test]
fn local_record_initializer() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl List { fn new() -> List { let ends = Links { previous: ptr::null_mut(), next: ptr::null_mut() }; List { ends, len: 0, nodes: Blocks::new() } } }"##,
    );
    assert!(out.contains("let ends = Links {"), "{out}");
    assert!(out.contains("previous: ptr::null_mut()"), "{out}");
    assert!(out.contains("nodes: Blocks::new()"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn labelled_while() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn scan(mut n: usize) { 'stride: while n > 0 { n -= 1; if n == 3 { continue 'stride; } if n == 1 { break 'stride; } } }"##,
    );
    assert!(out.contains("'stride: while n > 0 {"), "{out}");
    assert!(out.contains("continue 'stride;"), "{out}");
    assert!(out.contains("break 'stride;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn macro_scoped_external_module_docs() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"// License
//! Documented.
mod gen;
macro_rules! gen { () => {} }
fn main() { gen!(); }"##,
    );
    assert!(
        out.contains("// License\n//! Documented.\nmod gen;\nmacro_rules! gen"),
        "{out}"
    );
    assert!(out.contains("gen!();"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_match_ranges() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn class(c: char) -> usize {
 match c { 'a'..='z' | 'A'..='Z' => 1, _ => 0 }
}
fn byte(c: u8) -> usize {
 match c { b'\t' | b' '..=b'~' | b'&' => 2, _ => 0 }
}
fn group(n: usize) -> usize {
 match n { ..=1 => 1, 2..4 => 2, hole @ LOW..=HIGH => hole, 100.. => 4, _ => 0 }
}"##,
    );
    assert!(
        out.contains("'\\u{61}'..='\\u{7a}' | '\\u{41}'..='\\u{5a}'"),
        "{out}"
    );
    assert!(out.contains("b'\\x09' | b' '..=b'~' | b'&'"), "{out}");
    assert!(out.contains("..=1 => 1"), "{out}");
    assert!(out.contains("2..4 => 2"), "{out}");
    assert!(out.contains("hole @ LOW..=HIGH => hole"), "{out}");
    assert!(out.contains("100.. => 4"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn restricted_ghost_visibility() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub(crate) struct Map { pub(super) ghost: u8, pub(super) ghost is_tree: { IsTree ghost }, pub(crate) ghost valid: { Bound ghost }, }"##,
    );
    assert!(out.contains("pub(super) ghost: u8,"), "{out}");
    assert!(
        out.contains("pub(super) ghost is_tree: { IsTree ghost },"),
        "{out}"
    );
    assert!(
        out.contains("pub(crate) ghost valid: { Bound ghost },"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn diagnostic_order_after_main() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"fn first() requires { True } {} fn main() { first(); } fn last() {}"##);
    assert!(out.contains("fn first()"), "{out}");
    assert!(out.contains("fn main()"), "{out}");
    assert!(out.contains("fn last()"), "{out}");
    assert!(
        out.find("fn first") < out.find("fn main") && out.find("fn main") < out.find("fn last"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn mixed_module_order_and_comment_only_library() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate("pub(crate) mod steps;\nmod plain;\nfn main() {}\n/// Later\nstruct Later;");
    let mut rest = out.as_str();
    for item in [
        "mod steps;",
        "mod plain;",
        "fn main()",
        "/// Later\nstruct Later;",
    ] {
        rest = rest.split_once(item).unwrap_or_else(|| panic!("{out}")).1;
    }
    assert_eq!(translate(&out), out);
    for code in [
        "// License\n//! No code.\n",
        "// License only\n",
        "struct Row;\n// End of file\n",
        "mod a;\n/// Public.\npub mod b;\nmod c;\n",
    ] {
        assert_eq!(translate(code), code);
    }
}

#[test]
fn method_record_and_macro_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct T; impl T { fn put(&self, n: u8) { emit(self, Row { n }); self.put_ref(&Row { n }); self.sink(bytes!(n: 8)); self.sink(horner!(n; 1, 2)); } }"##,
    );
    assert!(out.contains("emit(self, Row { n })"), "{out}");
    assert!(out.contains("self.put_ref(&Row { n })"), "{out}");
    assert!(out.contains("bytes!(n: 8)"), "{out}");
    assert!(out.contains("horner!(n; 1, 2)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn fallible_entry_types() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"use std::io; fn main() -> io::Result<()> { write_file()?; Ok(()) }"##);
    assert!(out.contains("fn main() -> io::Result<()>"), "{out}");
    assert!(out.contains("write_file()?;"), "{out}");
    assert!(out.contains("Ok(())"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn unit_result_without_dialect() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"fn main() -> Result<(), Error> { Ok(()) }"##);
    assert!(out.contains("fn main() -> Result<(), Error>"), "{out}");
    assert!(out.contains("Ok(())"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_procedure_pointers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#![dialect(Rust)]
fn pages_held(size: usize, trim: fn()) -> usize { trim(); size }"##,
    );
    assert!(
        out.contains("fn pages_held(size: usize, trim: fn()) -> usize"),
        "{out}"
    );
    assert!(out.contains("trim();"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn destructuring_and_receiver_updates() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl T { fn swap(&mut self, mut x: u8) { (self.a, x) = (x, self.a); } fn append(mut self, text: String) -> Self { self += text; self } }"##,
    );
    assert!(out.contains("(self.a, x) = (x, self.a);"), "{out}");
    assert!(out.contains("self += text;"), "{out}");
    for bad in [
        "impl T { fn swap(&mut self,x:u8) { (self.a,x)=(x,self.a); } }",
        "impl T { fn set(&mut self, x:T) { self = x; } }",
        "impl T { fn pair(mut a:u8, mut b:u8) { (a,b) += (b,a); } }",
    ] {
        assert!(
            t.translate_with(bad, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn projected_mutable_call_root() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl T { fn set(&mut self, slice: &mut [u8], value: u8) { *self.as_mut() = value; *item(slice, 0) = value; self.block.parts_mut().0.capacity = 1; } }"##,
    );
    assert!(out.contains("*self.as_mut() = value;"), "{out}");
    assert!(out.contains("*item(slice, 0) = value;"), "{out}");
    assert!(
        out.contains("self.block.parts_mut().0.capacity = 1;"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn unit_method_choice() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl T { fn select(&mut self, flag: bool) { if flag { self.move_first() } else { self.pass_first() } } }"##,
    );
    assert!(
        out.contains("if flag { self.move_first() } else { self.pass_first() }"),
        "{out}"
    );
    assert!(t.translate_with("impl T { fn select(&mut self, flag: bool) { if flag { self.move_first() } else { 1 } } }", "rattle", "rattle", Options::default()).is_err());
    assert_eq!(translate(&out), out);
}

#[test]
fn method_statement_branches() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl T { fn step(&mut self, a: bool, b: bool) -> u8 { let mut n = 0; if a { self.start(); } else if b { n += 1; } else { let v = 2; n = v; } n } }"##,
    );
    assert!(out.contains("} else if b {"), "{out}");
    assert!(out.contains("} else {"), "{out}");
    assert!(out.contains("n = v;"), "{out}");
    assert!(t.translate_with("impl T { fn step(&mut self, a: bool, b: bool) -> u8 { let n = 0; if a { self.start(); } else if b { n += 1; } else { let v = 2; n = v; } n } }", "rattle", "rattle", Options::default()).is_err());
    assert_eq!(translate(&out), out);
}

#[test]
fn method_record_base() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl FileTimes { fn set(self, time: T) -> Self { Self { accessed: Some(time), ..self } } fn end(range: &Self) -> Ends { Ends { end: RangeBounds::<T>::end_bound(range) } } }"##,
    );
    assert!(out.contains("..self"), "{out}");
    assert!(out.contains("RangeBounds::<T>::end_bound(range)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn negative_trait_implementation() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl<T> !Send for Lender<T> {} impl !Sync for PhantomPinned {} impl Copy for ! {} impl ! {}"##,
    );
    assert!(out.contains("impl<T> !Send for Lender<T>"), "{out}");
    assert!(out.contains("impl !Sync for PhantomPinned"), "{out}");
    assert!(out.contains("impl Copy for ! {"), "{out}");
    assert!(out.contains("impl ! {"), "{out}");
    for bad in ["impl !Send {}", "impl !Send for T { fn run() {} }"] {
        assert!(
            t.translate_with(bad, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn constant_size_arithmetic() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"static TAGS: [u8; 255 + WINDOW] = [0; 255 + WINDOW]; struct Words([u32; KINDS * WORDS]);"##,
    );
    assert!(out.contains("[u8; 255 + WINDOW]"), "{out}");
    assert!(out.contains("[u32; KINDS * WORDS]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_method_assignment_operators() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Wide { fn scale(mut x: u32) -> u32 { for _ in 0..2 { x += 4; x = x + x * 2; x *= x + 2; } x } }"##,
    );
    assert!(out.contains("x += 4;"), "{out}");
    assert!(out.contains("x = x + x * 2;"), "{out}");
    assert!(out.contains("x *= x + 2;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn character_and_alias_casts() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"type Address = *mut u8; impl T { fn as_char(byte: u8) -> char { byte as char } fn bytes(bytes: &[u8]) { for byte in bytes { emit(*byte as char); } } fn cast(at: usize) -> Address { at as Address } }"##,
    );
    assert!(out.contains("byte as char"), "{out}");
    assert!(out.contains("*byte as char"), "{out}");
    assert!(out.contains("at as Address"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn nested_static_record() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"static SHARED: Shared = Shared { next_id: 1, spares: Spares { first: 0 as *mut Link } };"##,
    );
    assert!(out.contains("spares: Spares"), "{out}");
    assert!(out.contains("as *mut Link"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn storage_block_argument() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"static LATE: Mutex<Late> = Mutex::new(Late { kept: 0 }); const ROWS: &[u64; 2] = &{ let mut rows = [0; 2]; rows[0] = 1; rows };"##,
    );
    assert!(out.contains("Mutex::new(Late {"), "{out}");
    assert!(out.contains("kept: 0"), "{out}");
    assert!(out.contains("&{"), "{out}");
    assert!(out.contains("rows[0] = 1;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn let_in_value_branch() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Val { fn next(&mut self) -> u8 { call(&mut |v| v) } fn val(self) -> u8 { take(if self.ready { let a = self.value; a } else { 0 }) } }"##,
    );
    assert!(out.contains("&mut (|v| v)"), "{out}");
    assert!(out.contains("let a = self.value;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn unit_let_else() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"#![dialect(Rust)]
fn check(items: &[u8]) { let slot: Option<&u8>; let None = items.get(0) else { abort() }; slot = None; }"##,
    );
    assert!(out.contains("let slot: Option<&u8>;"), "{out}");
    assert!(out.contains("let None = items.get(0) else"), "{out}");
    assert!(out.contains("slot = None;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn match_comments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn check(a: u8) -> u8 { match a { 1 => 2, // first
// fallback
_ => 3, // end
} }"##,
    );
    assert!(out.contains("1 => 2, // first"), "{out}");
    assert!(out.contains("// fallback"), "{out}");
    assert!(out.contains("_ => 3, // end"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn unit_iteration_and_loop_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn count(items: Items) -> u8 { for () in items {} let result = loop { match next() { Some(n) => break n, None => continue } }; result }"##,
    );
    assert!(out.contains("for () in items"), "{out}");
    assert!(out.contains("loop {"), "{out}");
    assert!(out.contains("break n"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn macro_index_and_borrow_not() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate(r##"fn pick(started: &bool) -> u8 { use_flag(&!*started); choose!(a, b)[1] }"##);
    assert!(out.contains("choose!(a, b)[1]"), "{out}");
    assert!(out.contains("!*started"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn proof_after_let_else() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn first(items: Items) -> u8 { let Some(first) = items.next() else { abort() }; prove! { valid first }; first }"##,
    );
    assert!(out.contains("abort()\n"), "{out}");
    assert!(out.contains("prove! { valid first };"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn derive_macro_rules() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"macro_rules! Debug { derive() ($item:item) => { builtin # derive_debug $crate::fmt }; ($n:expr) => { $n }; }"##,
    );
    assert!(out.contains("derive() ($item:item) =>"), "{out}");
    assert!(out.contains("($n:expr) =>"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn owned_slice_write() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl<'a, T> MutSlice<'a, T> { fn fill(self, n: usize, x: T) { self[n] = x; } }"##,
    );
    assert!(out.contains("self[n] = x;"), "{out}");
    assert!(
        t.to_meta(&out.replace("fill(self,", "fill(&self,"), "rattle")
            .is_err()
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn method_function_argument() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl V { fn filter(&mut self) { retain(self, valid); } } fn valid(n: u8) -> bool { n > 0 }"##,
    );
    assert!(out.contains("retain(self, valid);"), "{out}");
    assert_eq!(translate(&out), out);
}
