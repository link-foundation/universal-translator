//! Native Rattle obligations and ordinary executable bodies travel together.
use universal_translator::{Options, Translator};

const SOURCE: &str = include_str!("../../examples/rattle/identity/src/lib.rt");

#[test]
fn contract_round_trip() {
    let t = Translator::new();
    let meta = t.to_meta(SOURCE, "rattle").unwrap();
    assert_eq!(
        meta.node("rattle").unwrap().nodes("routines")[0].nodes("conditions")[0].str("term"),
        Some("result ≡ x")
    );
    let expected = SOURCE.replace("    x\n", "    return x;\n");
    let options = Options::default();
    assert_eq!(
        t.from_meta_with(&meta, "rattle", Some("rattle"), options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_with(SOURCE, "rattle", "rattle", options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_fragment(SOURCE, "rattle", "rattle", options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_partial(SOURCE, "rattle", "rattle", options, false)
            .unwrap()
            .text,
        expected
    );
}

#[test]
fn nested_terms_and_ghost_imports() {
    let clauses = r#"requires { x ≡ x }
    ghost y { f { "}" } }
    ensures"#;
    let text = "ghost { from A use B };\n".to_owned()
        + &SOURCE.replace("ensures", clauses)
        + "\nfn main() {\n}\n";
    let out = Translator::new()
        .translate_with(&text, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(out.starts_with("ghost { from A use B };\n#[total]"));
    assert!(out.contains(clauses));
    assert!(out.contains("fn main()"));
}

#[test]
fn refuses_lost_or_malformed_obligations() {
    let t = Translator::new();
    for target in ["rust", "javascript", "python"] {
        assert!(
            t.translate_with(SOURCE, "rattle", target, Options::default())
                .unwrap_err()
                .to_string()
                .contains("cannot preserve AnTT")
        );
        assert!(
            t.translate_partial(SOURCE, "rattle", target, Options::default(), false)
                .is_err()
        );
    }
    for bad in ["{", "{}", "( x )"] {
        assert!(
            t.to_meta(&SOURCE.replace("{ result ≡ x }", bad), "rattle")
                .is_err()
        );
    }
}
