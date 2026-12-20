//! Mirror of js/tests/python-assignments.test.js.
use universal_translator::{Mode, Translator};

#[test]
fn captures_rhs_values_before_rebinding_names() {
    let translator = Translator::new();
    for (source, expected) in [
        (
            "a,b=0,1\na,b=b,a+b",
            "const utAssignment0 = 0;\nconst utAssignment2 = 1;\nlet a = utAssignment0;\nlet b = utAssignment2;\nconst utAssignment8 = b;\nconst utAssignment10 = a + b;\na = utAssignment8;\nb = utAssignment10;\n",
        ),
        (
            "a=1\nb=2\nif True: a,b=b,a",
            "let a = 1;\nlet b = 2;\nif (true) {\n    const utAssignment11 = b;\n    const utAssignment13 = a;\n    a = utAssignment11;\n    b = utAssignment13;\n}\n",
        ),
        (
            "a,b = first(), second()\nut_assignment_0 = 5",
            "const utAssignment0Guard1 = first();\nconst utAssignment2 = second();\nconst a = utAssignment0Guard1;\nconst b = utAssignment2;\nconst utAssignment0 = 5;\n",
        ),
    ] {
        assert_eq!(
            translator
                .translate(source, "python", "javascript", Mode::default())
                .unwrap(),
            expected
        );
    }
}

#[test]
fn rejects_unsupported_unpacking_and_conflicting_targets() {
    let translator = Translator::new();
    for source in [
        "a,b = pair()",
        "a,b = 1,2,3",
        "a,b = 1,",
        "a,*b = 1,2",
        "a,b[0] = 1,2",
        "a,b.x = 1,2",
        "a,a = 1,2",
        "newName,new_name = 1,2",
        "a,True = 1,2",
        "a,__debug__ = 1,2",
        "a,b = c = 1,2",
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn shared_branch_locals_remain_unbound_until_written() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "def pick(i):\n    if i == 1:\n        result = 21\n    if i == 2:\n        result = 17\n    result = result + 1\n    return result\nprint(pick(1))\nprint(pick(2))\n";
    for (to, cell) in [
        ("go", "result := []int{}"),
        ("rust", "let mut result: Vec<i64> = vec![];"),
    ] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "python"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(report.translation.contains(cell), "{}", report.translation);
        assert!(report.translation.contains("return result[0]"));
        for changed in [
            report.translation.replace("21", "20"),
            report.translation.replacen("result[0]", "result[1]", 1),
        ] {
            assert!(!check(Some(&changed)).equivalent);
        }
        let scratch = "total = 0\nwhile total < 2:\n    x = total + 1\n    total = x\nwhile total < 3:\n    x = total + 1\n    total = x\nprint(total)\n";
        assert!(
            !translator
                .translate(scratch, "python", to, Mode::default())
                .unwrap()
                .contains("[0]")
        );
    }
}

#[test]
fn conditional_returns_evaluate_the_test_once_before_the_selected_call() {
    let source = "def pick(): return first() if check() else second()";
    assert_eq!(
        Translator::new()
            .translate(source, "python", "javascript", Mode::default())
            .unwrap(),
        "function pick() {\n    if (check()) {\n        return first();\n    } else {\n        return second();\n    }\n}\n"
    );
}

#[test]
fn nested_conditional_returns_associate_to_the_right() {
    let translator = Translator::new();
    let translate = |source: &str| {
        translator
            .translate(source, "python", "javascript", Mode::default())
            .unwrap()
    };
    let explicit =
        "def sign(x):\n    if x > 0: return 1\n    elif x < 0: return -1\n    else: return 0";
    for expression in [
        "1 if x > 0 else -1 if x < 0 else 0",
        "(1 if x > 0 else (-1 if x < 0 else 0))",
    ] {
        assert_eq!(
            translate(&format!("def sign(x): return {expression}")),
            translate(explicit)
        );
    }
}

#[test]
fn conditional_returns_reject_missing_operands_and_lambda_bodies() {
    let translator = Translator::new();
    for expression in [
        "x if ok",
        "x if else y",
        "x if ok else",
        "if ok else y",
        "lambda: x if ok else y",
        "x if a if b else c else y",
    ] {
        let source = format!("def f(): return {expression}");
        assert!(translator.to_meta(&source, "python").is_err(), "{source}");
    }
}

#[test]
fn conditional_returns_preserve_each_branch() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "def sign(x): return 1 if x > 0 else -1 if x < 0 else 0\nprint(sign(7))";
    for to in ["go", "rust", "javascript"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "python"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        let changed = report.translation.replace("return -1", "return -2");
        assert!(!check(Some(&changed)).equivalent);
    }
}
