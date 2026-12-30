use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn qualifies_an_outer_ada_loop_index_compared_outside_its_range() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/130.json")).unwrap();
    let result = check_equivalence(
        &Translator::new(),
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "ada"),
        Options {
            mode: Mode::Literal,
            ..Options::default()
        },
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("Long_Long_Integer'(Pass) /= 2"));
    assert!(result.translation.contains("Long_Long_Integer'(Pass) /= 1"));
}
