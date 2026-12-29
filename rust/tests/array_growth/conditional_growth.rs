use universal_translator::{Translator, translator::meaning_difference};

#[test]
fn conditional_growth_counts_only_executed_appends() {
    let translator = Translator::new();
    let source = "const xs = [1, 2]; const ys = xs; if (ys[0] === 1) { ys[0] = 7; if (xs[0] === 7) ys.push(ys[0]); } else { ys.push(5); } console.log(xs[0]); console.log(xs.length);";
    let expected = "const xs = [1, 2, 0, 0]; let utcount0 = 2; if (xs[0] === 1) { xs[0] = 7; if (xs[0] === 7) { xs[utcount0] = xs[0]; utcount0 = utcount0 + 1; } } else { xs[utcount0] = 5; utcount0 = utcount0 + 1; } console.log(xs[0]); console.log(utcount0);";
    let read = |text| translator.to_meta(text, "javascript").unwrap();
    assert_eq!(meaning_difference(&read(expected), &read(source)), None);
}

#[test]
fn leaves_unproven_growth_and_existing_count_names_alone() {
    let translator = Translator::new();
    for extra in [
        "const UTCOUNT0 = 9;",
        "console.log(xs[2]);",
        "console.log(xs);",
        "xs[2] = 3;",
    ] {
        let source = format!(
            "const xs = [1, 2]; xs[0] = 7; if (xs[0] === 7) xs.push(5); {extra} console.log(xs.length);"
        );
        let program = translator.to_meta(&source, "javascript").unwrap();
        let statements = program.node("main").unwrap().nodes("statements");
        assert!(
            statements
                .last()
                .unwrap()
                .node("value")
                .unwrap()
                .is("Length"),
            "{source}"
        );
        assert_eq!(
            statements[0].node("value").unwrap().nodes("elements").len(),
            2,
            "{source}"
        );
    }
}

#[test]
fn trims_final_array_argument_before_encoding_a_ppm_image() {
    use universal_translator::Mode;
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/1548.json")).unwrap();
    let js = task["source"].as_str().unwrap();
    for (from, source) in [
        ("javascript", js),
        ("rust", task["sources"]["rust"].as_str().unwrap()),
    ] {
        let input = translator.to_meta(source, from).unwrap();
        for target in [
            "wat", "nasm", "gas", "arm64", "cil", "jvm", "llvm", "fortran",
        ] {
            let output = translator
                .translate(source, from, target, Mode::default())
                .unwrap();
            assert_eq!(
                meaning_difference(&input, &translator.to_meta(&output, target).unwrap()),
                None,
                "{from} to {target}"
            );
        }
    }
    for suffix in ["raster.push(0);", "console.log(raster.length);"] {
        let error = translator
            .translate(
                &format!("{js}{suffix}"),
                "javascript",
                "wat",
                Mode::default(),
            )
            .unwrap_err();
        assert!(error.to_string().contains("array-growth"));
    }
}

#[test]
fn machine_buffers_and_parameters_are_local_to_each_procedure() {
    let translator = Translator::new();
    let source = "function build(n) { const buffer = []; while(n > 0) { buffer.push(n); n -= 1; } return buffer; } function size(buffer) { return buffer.length; } const buffer = build(3); let k = 4; while (k > 0) { buffer.push(k); k -= 1; } const count = size(buffer); console.log(count);";
    let input = translator.to_meta(source, "javascript").unwrap();
    for target in ["llvm", "wat"] {
        let output = translator
            .translate(source, "javascript", target, Default::default())
            .unwrap();
        assert_eq!(
            meaning_difference(&input, &translator.to_meta(&output, target).unwrap()),
            None
        );
    }
}
