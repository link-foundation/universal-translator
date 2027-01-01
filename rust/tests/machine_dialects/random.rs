use super::{Mode, Translator, meaning_difference};

#[test]
fn llvm_and_fortran_draws_stay_next_to_their_single_assignment_or_branch() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../../examples/rosetta/6102.json"),
        include_str!("../../../examples/rosetta/6114.json"),
        include_str!("../../../examples/rosetta/7373.json"),
        include_str!("../../../examples/rosetta/8935.json"),
        include_str!("../../../examples/rosetta/9651.json"),
        include_str!("../../../examples/rosetta/10323.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        for (from, source) in [
            ("javascript", &task["source"]),
            ("rust", &task["sources"]["rust"]),
        ] {
            let input = source.as_str().unwrap();
            let expected = translator.to_meta(input, from).unwrap();
            for target in ["llvm", "fortran"] {
                let written = translator
                    .translate(input, from, target, Mode::default())
                    .unwrap();
                let actual = translator.to_meta(&written, target).unwrap();
                assert_eq!(meaning_difference(&expected, &actual), None);
            }
        }
    }
}

#[test]
fn rejects_repeated_or_delayed_llvm_draw_results() {
    let translator = Translator::new();
    let source = "const secret = 1 + Math.floor(Math.random() * 10); console.log(secret);";
    let llvm = translator
        .translate(source, "javascript", "llvm", Mode::default())
        .unwrap();
    let store = llvm
        .lines()
        .find(|line| line.contains("store i64") && line.ends_with("ptr %secret.addr"))
        .unwrap();
    for replacement in [
        format!("{store}\n{store}"),
        format!("  store i64 0, ptr %secret.addr\n{store}"),
    ] {
        let error = translator
            .to_meta(&llvm.replace(store, &replacement), "llvm")
            .unwrap_err();
        assert!(error.to_string().contains("immediate consumer"), "{error}");
    }
}

#[test]
fn rejects_delayed_draw_branches_and_constant_fortran_comparisons() {
    let translator = Translator::new();
    let source = "if (Math.floor(Math.random() * 2) === 1) { console.log(1); }";
    let llvm = translator
        .translate(source, "javascript", "llvm", Mode::default())
        .unwrap();
    let branch = llvm.lines().find(|line| line.contains("br i1 ")).unwrap();
    // An adjacent second terminator is already invalid before checking uses.
    let malformed = llvm.replace(branch, &format!("{branch}\n{branch}"));
    let error = translator.to_meta(&malformed, "llvm").unwrap_err();
    assert!(
        error.to_string().contains("neither branch target"),
        "{error}"
    );
    let (_, fallthrough) = branch.rsplit_once("label %").unwrap();
    let repeated = branch.replace(&format!("%{fallthrough}"), "%repeated");
    for changed in [
        llvm.replace(
            branch,
            &format!("  call i64 @ut_host_random_below(i64 2)\n{branch}"),
        ),
        llvm.replace(
            &format!("{fallthrough}:"),
            &format!("{fallthrough}:\n{repeated}\nrepeated:"),
        ),
    ] {
        let error = translator.to_meta(&changed, "llvm").unwrap_err();
        assert!(error.to_string().contains("immediate consumer"), "{error}");
    }
    let error = translator
        .translate(
            &source.replace("=== 1", "=== 2"),
            "javascript",
            "fortran",
            Mode::default(),
        )
        .unwrap_err();
    assert!(error.to_string().contains("complete value"), "{error}");
}
