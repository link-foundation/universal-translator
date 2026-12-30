use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn read_nested_values_extents_and_zero_initialized_elements() {
    let t = Translator::new();
    let original = include_str!("../../examples/programs/library/cpp-fixed-array.cpp");
    let mixed = original.replace("numbers.at(1).at(0)", "numbers.at(1)[0]");
    for source in [original, &mixed] {
        for target in ["javascript", "python", "rust", "wat", "bash", "gml", "llvm"] {
            let report =
                check_equivalence(&t, (source, "cpp"), (None, target), Options::default()).unwrap();
            assert!(report.equivalent, "{target}: {:?}", report.differences);
        }
        let python = t
            .translate(source, "cpp", "python", Mode::default())
            .unwrap();
        assert!(python.contains("apple[]"), "{python}");
    }
    assert!(
        t.translate(&mixed, "cpp", "cpp", Mode::default())
            .unwrap()
            .contains("numbers.at(1)[0]")
    );
    for changed in [
        original.replace("1, 2", "side_effect(), 2"),
        original.replace("at(1)", "at(2)"),
        original.replace("fallFruit[1]", "fallFruit[i]"),
        original.replace("int, 2", "int, 1"),
        original.replacen("std::cout", "update(numbers); std::cout", 1),
        original.replace("pear", "pear\\0hidden"),
    ] {
        assert!(
            t.translate(&changed, "cpp", "python", Mode::default())
                .is_err(),
            "{changed}"
        );
    }
}
