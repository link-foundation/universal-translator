use super::{Mode, Translator, translate};

#[test]
fn preserves_python_list_literal_types_across_real_array_inference() {
    // CPython 3.12.3 sums these to 0.0, but the all-float list to 4.0.
    let source = "print(sum([1e20, 3, 1, -1e20]))\n";
    let written = translate(source, "python", "python");
    assert!(written.contains(", 3, 1, -"), "{written}");

    let source = "def first(values):\n    return values[0]\nprint(first([1, 2]))\nprint(first([1.0, 2.0, 1, -4, 5e0]))\n";
    let t = Translator::new();
    let meta = t.to_meta(source, "python").unwrap();
    let write = |target| {
        t.from_meta(&meta, target, Some("python"), Mode::default())
            .unwrap()
    };
    let python = write("python");
    assert!(python.contains("first([1, 2])"), "{python}");
    assert!(python.contains("first([1.0, 2.0, 1, -4, 5.0])"), "{python}");
    let rust = write("rust");
    assert!(rust.contains("vec![1.0, 2.0, 1.0, -4.0, 5.0]"), "{rust}");
}
