use universal_translator::{Mode, Translator};

#[test]
fn appends_to_list_results_and_file_bytes() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "javascript",
            "function make() { const a = []; return a; } const xs = make(); xs.push(7);",
        ),
        (
            "python",
            "def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)",
        ),
        (
            "go",
            "func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }",
        ),
        (
            "rust",
            "fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }",
        ),
        (
            "javascript",
            "import { readFileBytes } from \"./common-library.mjs\";\nconst xs = readFileBytes(\"bytes.bin\"); xs.push(7);",
        ),
    ] {
        let (target, call) = if language == "python" {
            ("javascript", "xs.push(7)")
        } else {
            ("python", "xs.append(7)")
        };
        let output = translator
            .translate(source, language, target, Mode::default())
            .unwrap();
        assert!(output.contains(call), "{output}");
    }
}

#[test]
fn leaves_uncertain_results_unresolved() {
    let translator = Translator::new();
    for body in [
        "if (true) return [];",
        "return 1;",
        "if (true) return []; return 1;",
        "let a = []; a = 1; return a;",
        "let a = []; if (true) { let a = 1; return a; } return a;",
    ] {
        let source = format!("function make() {{ {body} }} const xs = make(); xs.push(7);");
        let err = translator
            .translate(&source, "javascript", "python", Mode::default())
            .unwrap_err();
        assert!(
            err.to_string().contains("does not support unknown-member"),
            "{err}"
        );
    }
}
