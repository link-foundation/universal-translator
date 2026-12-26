//! Native numeric bindings shared with js/tests/absolute-value.test.js.
use universal_translator::meta::ontology::terms_of;
use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn round_trips_grouped_integer_and_real_arguments() {
    let translator = Translator::new();
    let bindings: &[(&str, &[&str])] = &[
        (
            "abs",
            &[
                "php", "php@7", "php@5", "swift", "swift@2", "swift@1", "perl", "julia", "r",
                "nim", "pascal", "fortran", "ada", "matlab", "gml", "elixir",
            ],
        ),
        (
            "math.abs",
            &[
                "lua",
                "lua@5.3",
                "lua@5.1",
                "scala",
                "scala@2.10",
                "scala@2.9",
            ],
        ),
        ("Math.abs", &["groovy"]),
        ("kotlin.math.abs", &["kotlin"]),
        ("std.math.abs", &["d"]),
        ("std::abs", &["cpp"]),
        (".abs", &["dart", "crystal"]),
        ("@abs", &["zig"]),
        ("ut_integer_abs", &["go"]),
        ("abs/fabs", &["c", "objc"]),
    ];
    for &(binding, targets) in bindings {
        for &to in targets {
            let mut source = String::from("const n = -4;\nconsole.log(Math.abs(n - 2));");
            if !matches!(to, "crystal" | "elixir") {
                source.push_str("\nconsole.log(Math.abs(-1.25));");
            }
            let translation = translator
                .translate(&source, "javascript", to, Mode::default())
                .unwrap();
            for name in binding.split('/') {
                assert!(
                    translation.contains(&format!("{name}(")),
                    "{to}: {translation}"
                );
            }
            if to == "go" {
                assert!(translation.contains("math.Abs(-1.25)"));
                assert!(translation.contains("import \"math\""));
                assert!(translation.contains("return -value"));
            }
            let result = check_equivalence(
                &translator,
                (&source, "javascript"),
                (Some(&translation), to),
                Options::default(),
            )
            .unwrap();
            assert!(result.equivalent, "{to}: {:?}", result.differences);
        }
    }
}

#[test]
fn does_not_trust_a_modified_go_helper() {
    let translator = Translator::new();
    let go = translator
        .translate(
            "console.log(Math.abs(-4));",
            "javascript",
            "go",
            Mode::default(),
        )
        .unwrap();
    let changed = go.replace("return -value", "return value");
    assert!(
        !terms_of(&translator.to_meta(&changed, "go").unwrap()).contains("library-absolute-value")
    );
}

#[test]
fn wide_c_and_objective_c_absolute_values() {
    let translator = Translator::new();
    let source = "console.log(Math.abs(-4294967296));";
    for to in ["c", "objc"] {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(result.translation.contains("llabs(-4294967296LL)"));
        assert!(result.equivalent);
    }
}
