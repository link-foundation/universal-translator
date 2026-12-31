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
    assert!(written.contains("$ys = [$xs[0], $xs[1]];"), "{written}");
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

#[test]
fn growth_through_typed_aliases_in_registered_editions() {
    use universal_translator::{Options, check_equivalence, translator::languages};
    let source = "const xs = [1, 2]; const ys = xs; ys.push(7); console.log(xs.length);";
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    let append = meta.node("main").unwrap().nodes("statements")[1];
    assert!(append.is("ArrayAppend"));
    assert_eq!(append.node("array").unwrap().str("name"), Some("xs"));
    for language in languages() {
        let id = language.id;
        let mut targets = vec![id.to_owned()];
        targets.extend(
            language
                .versions
                .into_iter()
                .map(|v| format!("{id}@{}", v.version)),
        );
        for target in targets {
            let check = check_equivalence(
                &translator,
                (source, "javascript"),
                (None, &target),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{target}: {error}"));
            assert!(check.equivalent, "{target}: {:?}", check.differences);
        }
    }
}

#[test]
fn alias_growth_observes_the_detached_allocation_in_order() {
    let source = "xs = [1, 2]\nys = xs\nzs = ys\nprint(len(xs))\nxs = [8, 9]\nzs.append(ys[0])\nprint(len(ys))\nprint(ys[2])\nprint(len(xs))";
    let translator = Translator::new();
    let written = translator
        .translate(source, "python", "javascript", Mode::default())
        .unwrap();
    let read = translator.to_meta(&written, "javascript").unwrap();
    let expected = translator.to_meta("const xs = [1, 2]; console.log(xs.length); const utarray0 = [8, 9]; xs.push(xs[0]); console.log(xs.length); console.log(xs[2]); console.log(utarray0.length);","javascript").unwrap();
    assert_eq!(meaning_difference(&expected, &read), None, "{written}");
    if crate::support::translation_only() {
        return;
    }
    match std::process::Command::new("node")
        .args(["-e", &written])
        .output()
    {
        Ok(result) => {
            assert!(
                result.status.success() && result.stderr.is_empty(),
                "{result:?}"
            );
            assert_eq!(result.stdout.as_slice(), b"2\n3\n1\n2\n");
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            eprintln!("Node unavailable, compared Meta only")
        }
        Err(error) => panic!("{error}"),
    }
}

#[test]
fn conditional_stores_and_appends_keep_the_original_allocation() {
    let translator = Translator::new();
    let source = "const xs = [1, 2]; const ys = xs; if (ys[0] === 1) { ys[0] = 7; if (xs[0] === 7) ys.push(ys[0]); } else { ys[0] = 5; } console.log(xs[0]); console.log(xs.length);";
    let direct = source.replace("const ys = xs; ", "").replace("ys", "xs");
    let expected = translator.to_meta(&direct, "javascript").unwrap();
    for target in ["php", "python"] {
        let output = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(!output.contains("ys"), "{output}");
        let read = translator.to_meta(&output, target).unwrap();
        assert_eq!(meaning_difference(&expected, &read), None, "{output}");
    }
}

#[test]
fn unproven_or_incompatible_alias_calls_are_not_portable_appends() {
    let translator = Translator::new();
    for effect in [
        r#"ys.push("a");"#,
        "ys.push(3, 4);",
        r#"if (true) ys.push("a");"#,
        "if (true) { const zs = ys; ys.push(3); }",
        "other(ys); ys.push(3);",
    ] {
        let source = format!("const xs = [1, 2]; const ys = xs; {effect} console.log(xs.length);");
        assert!(
            translator
                .translate(&source, "javascript", "python", Mode::default())
                .is_err(),
            "{source}"
        );
    }
}

#[test]
fn respects_php_copies_before_and_after_conditional_stores() {
    let translator = Translator::new();
    let before = r#"<?php $xs = [1, 2]; $ys = $xs; if ($xs[0] === 1) { $ys[0] = 7; } echo $xs[0] . "\n"; echo $ys[0] . "\n";"#;
    let after = r#"<?php $xs = [1, 2]; if ($xs[0] === 1) { $xs[0] = 7; } $ys = $xs; $xs[0] = 5; $zs = $ys; $ys[1] = 3; echo $zs[1] . "\n"; echo $ys[0] . "\n";"#;
    for (source, declaration) in [
        (before, "const ys = [1, 2];"),
        (after, "const ys = [xs[0], xs[1]];"),
        (after, "const zs = [ys[0], ys[1]];"),
    ] {
        let output = translator
            .translate(source, "php", "javascript", Mode::default())
            .unwrap();
        assert!(output.contains(declaration), "{output}");
    }
}

#[test]
fn resolves_aliases_and_php_copies_across_scalar_branch_conditions() {
    let translator = Translator::new();
    let source = "const xs = [1, 2]; const ys = xs; const flag = ys[0] === 1; if (flag) { ys[0] = 7; ys.push(5); } console.log(xs[0]); console.log(xs.length);";
    let direct = source.replace("const ys = xs; ", "").replace("ys", "xs");
    let output = translator
        .translate(source, "javascript", "php", Mode::default())
        .unwrap();
    assert!(!output.contains("ys"), "{output}");
    let expected = translator.to_meta(&direct, "javascript").unwrap();
    let read = translator.to_meta(&output, "php").unwrap();
    assert_eq!(meaning_difference(&expected, &read), None, "{output}");

    let copy = r#"<?php $xs = [1, 2]; $flag = true; if ($flag) { $xs[0] = 7; } $ys = $xs; $xs[0] = 3; echo $ys[0] . "\n";"#;
    let written = translator
        .translate(copy, "php", "javascript", Mode::default())
        .unwrap();
    assert!(written.contains("const ys = [xs[0], xs[1]];"), "{written}");
}

#[test]
fn directs_later_stores_to_the_array_selected_by_a_conditional_rebind() {
    let translator = Translator::new();
    for (source, direct) in [
        (
            "const xs = [1]; const zs = [2]; let ys = xs; if (ys[0] === 1) ys = zs; ys[0] = 7; console.log(xs[0]); console.log(zs[0]);",
            "const xs = [1]; const zs = [2]; if (xs[0] === 1) { zs[0] = 7; console.log(xs[0]); console.log(zs[0]); } else { xs[0] = 7; console.log(xs[0]); console.log(zs[0]); }",
        ),
        (
            "let xs = [1]; const utarray0 = xs; if (xs[0] === 1) { xs = [3]; xs[0] = 9; } else { xs = [4]; } utarray0[0] = 7; console.log(xs[0]); console.log(utarray0[0]);",
            "const xs = [1]; const utarray1 = [3]; const utarray2 = [4]; if (xs[0] === 1) { utarray1[0] = 9; xs[0] = 7; console.log(utarray1[0]); console.log(xs[0]); } else { xs[0] = 7; console.log(utarray2[0]); console.log(xs[0]); }",
        ),
        (
            "let xs = [1]; const ys = xs; if (xs[0] === 1) { ys[0] = 4; xs = [xs[0]]; } ys[0] = 7; console.log(xs[0]);",
            "const xs = [1]; const utarray0 = [0]; if (xs[0] === 1) { xs[0] = 4; utarray0[0] = xs[0]; xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(xs[0]); }",
        ),
        (
            "let xs = [1]; const ys = xs; if (xs[0] === 2) xs = [3]; if (ys[0] === 2) xs = [4]; ys[0] = 7; console.log(xs[0]);",
            "const xs = [1]; const utarray0 = [4]; const utarray1 = [3]; if (xs[0] === 2) { if (xs[0] === 2) { xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(utarray1[0]); } } else { if (xs[0] === 2) { xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(xs[0]); } }",
        ),
    ] {
        let expected = translator.to_meta(direct, "javascript").unwrap();
        for target in ["php", "python"] {
            let written = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            let read = translator.to_meta(&written, target).unwrap();
            assert_eq!(meaning_difference(&expected, &read), None, "{written}");
        }
    }
}

#[test]
fn rejects_a_computed_rebind_of_a_constant() {
    let translator = Translator::new();
    let source = "let xs = [1]; const ys = xs; if (xs[0] === 1) { ys[0] = 4; xs = [xs[0]]; } ys[0] = 7; console.log(xs[0]);";
    assert!(
        translator
            .to_meta(&source.replace("let", "const"), "javascript")
            .is_err()
    );
}

#[test]
fn snapshots_php_copies_after_stores_at_known_immutable_indices() {
    let translator = Translator::new();
    let write = |binding: &str| {
        let source = format!(
            r#"<?php $xs = [1]; {binding} $xs[$i] = 4; $ys = $xs; $xs[0] = 7; echo $ys[0] . "\n";"#
        );
        translator
            .translate(&source, "php", "javascript", Mode::default())
            .unwrap()
    };
    for binding in ["$i = 0;", "$j = 0; $i = $j;"] {
        let output = write(binding);
        assert!(output.contains("const ys = [xs[0]];"), "{output}");
        assert!(output.contains("xs[i] = 4;"), "{output}");
        assert!(output.contains("console.log(ys[0]);"), "{output}");
    }
    for binding in ["$i = 1;", "$i = 0; $i = 1;"] {
        let output = write(binding);
        assert!(!output.contains("const ys = [xs[0]];"), "{output}");
    }
}

#[test]
fn long_chains_stay_linear_when_switching_between_new_and_existing_arrays() {
    let translator = Translator::new();
    let branch = "if (xs[0] === 1) { xs = [xs[0] + 1, xs[1] + 1]; } else { xs = ys; } ";
    for count in [12, 13] {
        let source = format!(
            "let xs = [1, 2]; const ys = xs; const utbuffer0 = 7; {}ys[0] = utbuffer0; console.log(xs[0]); console.log(xs[1]);",
            branch.repeat(count)
        );
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let pool = meta.node("main").unwrap().nodes("statements")[0];
        assert_eq!(pool.str("name"), Some("utbuffer1"));
        assert_eq!(
            pool.node("value").unwrap().nodes("elements").len(),
            2 * (count + 1)
        );
        let php = translator
            .translate(&source, "javascript", "php", Mode::default())
            .unwrap();
        assert_eq!(php.matches("if (").count(), count);
        let read = translator.to_meta(&php, "php").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{php}");
    }
}

#[test]
fn avoids_offset_lowering_for_escaping_arrays_and_out_of_slice_indices() {
    let translator = Translator::new();
    let branch = "if (xs[0] === 1) xs = [2]; ";
    for read in ["xs", "xs[1]", "xs.length"] {
        let source = format!(
            "let xs = [1, 2]; const ys = xs; {}ys[0] = 7; console.log({read});",
            branch.repeat(4)
        );
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let first = meta.node("main").unwrap().nodes("statements")[0];
        assert_eq!(first.str("name"), Some("xs"));
    }
}

#[test]
fn trims_machine_array_before_final_call_and_rejects_early_transfers() {
    let program = "function display(...values) { console.log(values.length); }
const squares = [];
let n = 1;
while (n <= 5) { squares.push(n * n); n++; }
display(...squares);";
    let t = Translator::new();
    let meta = t.to_meta(program, "javascript").unwrap();
    for to in ["wat", "nasm", "gas", "arm64", "cil", "jvm", "llvm"] {
        let text = t.from_meta(&meta, to, None, Mode::default()).unwrap();
        assert_eq!(
            meaning_difference(&meta, &t.to_meta(&text, to).unwrap()),
            None,
            "{to}"
        );
    }
    for extra in [
        "squares.push(9);",
        "display(...squares);",
        "console.log(squares.length);",
    ] {
        let error = t
            .translate(
                &format!("{program}{extra}"),
                "javascript",
                "wat",
                Mode::default(),
            )
            .unwrap_err();
        assert!(error.to_string().contains("array-growth"), "{error}");
    }
}

#[test]
fn allows_writes_to_text_arrays_returned_by_functions() {
    let translator = Translator::new();
    let source = r#"function make(n) { return new Array(n).fill("a"); }
        const words = make(2);
        const original = make(2);
        words[0] = "longer";
        console.log(words[0] + original[1]);"#;
    let expected = translator.to_meta(source, "javascript").unwrap();
    for target in ["swift", "swift@1", "nim"] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains("var words = make(2)"), "{written}");
        assert!(written.contains("let original = make(2)"), "{written}");
        let actual = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
    }
}
