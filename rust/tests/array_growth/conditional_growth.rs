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
