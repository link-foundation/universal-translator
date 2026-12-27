use universal_translator::{Mode, Options, Translator, check_equivalence};

fn ada(page: &str) -> String {
    let task: serde_json::Value = serde_json::from_str(page).unwrap();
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
    result.translation
}

#[test]
fn sorts_a_writable_copy_of_an_array_literal() {
    let output = ada(include_str!("../../examples/rosetta/2337.json"));
    assert!(output.contains("A : Integer_Array := Initial_A;"));
}

#[test]
fn retains_signed_computed_exponents_and_the_empty_product() {
    let output = ada(include_str!("../../examples/rosetta/10023.json"));
    assert!(output.to_lowercase().contains("ut_integer_power"));
    assert!(output.contains("Product : Long_Float := 1.0;"));
}

#[test]
fn field_updates_keep_the_original_ada_object_handle() {
    let source = include_str!("../../examples/programs/objects-and-concurrency/classes.js");
    let result = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "ada"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(!result.translation.contains("Initial_Ut_Obj_Self"));
}
