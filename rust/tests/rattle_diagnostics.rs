//! Preserve source distinctions that the pinned compiler diagnoses.
use universal_translator::{Options, Translator};

fn round_trip(input: &str) -> String {
    let t = Translator::new();
    let translate = |source: &str| t.translate_with(source, "rattle", "rattle", Options::default());
    let out = translate(input).unwrap();
    assert_eq!(translate(&out).unwrap(), out);
    out
}

#[test]
fn leaves_expression_macros_in_item_position() {
    let out = round_trip(r#"fn main() {} format!("{}", 1);"#);
    assert!(out.contains("}\nformat!("), "{out}");
}

#[test]
fn distinguishes_trait_bounds_from_proof_clauses() {
    for name in ["spec", "always"] {
        for comma in ["", ","] {
            let input = format!(
                "trait {name} {{}} fn main() {{ fn f<T>() where T: for<'a> {name}{comma} {{}} }}"
            );
            let out = round_trip(&input);
            assert!(out.contains(&format!("for<'a> {name}{comma}\n")), "{out}");
        }
    }
}

#[test]
fn ends_a_statement_block_before_dereference() {
    let out = round_trip("#![dialect(Rust)] fn byte(x: &u8) -> u8 { { check(x); } *x }");
    assert!(out.contains("return *x;"), "{out}");
    let product = round_trip("#![dialect(Rust)] fn mul(x: u8) -> u8 { ({ x }) * x }");
    assert!(product.contains(" * x;"), "{product}");
}

#[test]
fn preserves_tail_values_in_a_constant_block() {
    let out = round_trip(
        r#"fn test() -> Option<u8> { const { if 1 < 2 { panic!("no") } else { None } } }"#,
    );
    assert!(
        out.contains("panic!(\"no\")\n") && out.contains("None\n"),
        "{out}"
    );
    assert!(round_trip("fn unit() { const { if true { call(); } } }").contains("call();"));
}

#[test]
fn preserves_chained_and_grouped_comparisons() {
    for expr in ["a < b < 3", "(a < b) == true"] {
        let out = round_trip(&format!("fn test(a: u8, b: u8) -> bool {{ {expr} }}"));
        assert!(out.contains(expr), "{out}");
    }
}

#[test]
fn retains_unresolved_captures_in_print_fields() {
    let out = round_trip(r#"fn show(n: u8) { println!("{} {} {missing}", n, Some(n)); }"#);
    assert!(out.contains(r#""{} {} {missing}", n, Some(n)"#), "{out}");
}

#[test]
fn reads_standalone_macro_fragments_as_statements_while_preserving_crate_items() {
    let t = Translator::new();
    let read = |source: &str| t.translate_fragment(source, "rattle", "python", Options::default());
    let statement = r#"println!("{}", 47);"#;
    assert_eq!(read(statement).unwrap(), "print(47)\n");
    assert_eq!(
        read(&format!("{statement}\n{statement}")).unwrap(),
        "print(47)\nprint(47)\n"
    );
    for source in [
        format!("{statement} fn main() {{}}"),
        format!("#[cfg(test)] {statement}"),
        format!("crate::{statement}"),
    ] {
        assert!(read(&source).is_err(), "{source}");
    }
}
