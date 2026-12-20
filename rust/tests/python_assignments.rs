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
