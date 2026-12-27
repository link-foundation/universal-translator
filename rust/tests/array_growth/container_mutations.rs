use universal_translator::{Mode, Translator, translator::meaning_difference};

#[test]
fn stores_through_shared_chains_without_rebinding_the_owner() {
    let translator = Translator::new();
    let expected = translator
        .to_meta(
            "const xs = [1, 2]; xs[0] = 7; console.log(xs[0]);",
            "javascript",
        )
        .unwrap();
    for (from, source) in [
        (
            "javascript@es6",
            "const xs = [1, 2]; const ys = xs; const zs = ys; zs[0] = 7; console.log(xs[0]);",
        ),
        (
            "python@3.12",
            "xs = [1, 2]\nys = xs\nys[0] = 7\nprint(xs[0])",
        ),
        (
            "javascript",
            "const xs = [1, 2]; const ys = xs; xs[0] = 7; console.log(ys[0]);",
        ),
    ] {
        let meta = translator.to_meta(source, from).unwrap();
        assert_eq!(meaning_difference(&expected, &meta), None);
        let owner = meta.node("main").unwrap().nodes("statements")[0];
        assert_eq!(owner.flag("mutable"), Some(false));
        assert_eq!(owner.flag("elementsAssigned"), Some(true));
        for target in ["php@5", "rust", "cpp", "swift", "python"] {
            let output = translator
                .translate(source, from, target, Mode::default())
                .unwrap();
            let read = translator.to_meta(&output, target).unwrap();
            assert_eq!(meaning_difference(&expected, &read), None, "{output}");
            assert!(!output.contains("ys"), "{output}");
            if target == "rust" {
                assert!(output.contains("let mut xs"), "{output}");
            }
        }
    }
}

#[test]
fn materializes_independent_php_array_values() {
    let source = r#"<?php $xs = array(1, 2); $ys = $xs; $ys[0] = 7; echo $xs[0] . "\n";"#;
    let output = Translator::new()
        .translate(source, "php@5", "javascript", Mode::default())
        .unwrap();
    for fragment in ["const ys = [1, 2];", "ys[0] = 7;", "console.log(xs[0]);"] {
        assert!(output.contains(fragment), "{output}");
    }
}

#[test]
fn preserves_detached_bindings_and_avoids_replaying_stale_initializers() {
    let translator = Translator::new();
    let source = "let xs = [1, 2]; const ys = xs; xs = [8, 9]; ys[0] = 7; console.log(xs[0]);";
    let written = translator
        .translate(source, "javascript", "python", Mode::default())
        .unwrap();
    assert!(
        written.contains("utarray0 = [8, 9]")
            && written.contains("xs[0] = 7")
            && written.contains("print(utarray0[0])"),
        "{written}"
    );
    let changed = r#"<?php $xs = [1, 2]; $xs[0] = 4; $ys = $xs; echo $ys[0] . "\n";"#;
    let written = translator
        .translate(changed, "php", "php", Mode::default())
        .unwrap();
    assert!(written.contains("$ys = $xs;"), "{written}");
    assert!(
        translator
            .to_meta(&source.replace("let", "const"), "javascript")
            .is_err()
    );
}

#[test]
fn stores_before_rebinding_remain_visible_in_the_old_allocation() {
    let translator = Translator::new();
    let source = "let xs = [1, 2]; const utarray0 = xs; utarray0[0] = 7; console.log(xs[0]); xs = [8, 9]; console.log(utarray0[0]); console.log(xs[0]);";
    let expected = "const xs = [1, 2]; xs[0] = 7; console.log(xs[0]); const utarray1 = [8, 9]; console.log(xs[0]); console.log(utarray1[0]);";
    let written = translator
        .translate(source, "javascript", "php", Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(
            &translator.to_meta(expected, "javascript").unwrap(),
            &translator.to_meta(&written, "php").unwrap()
        ),
        None,
        "{written}"
    );
}
