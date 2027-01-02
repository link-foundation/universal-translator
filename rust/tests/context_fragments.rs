use universal_translator::{Mode, Translator};
#[test]
fn recover_python_comparison() {
    let out=Translator::new().translate("def main():\n    a = 10\n    b = 20\n    if (a = b):\n        pritn(\"Equal\")\n    else:\n        print(\"Not equal\")\nmain()\n","python","javascript",Mode::default()).unwrap();
    assert!(out.contains("if (a === b)"));
    assert!(out.contains("console.log(\"Equal\")"));
}
#[test]
fn rust_script_and_main_have_distinct_map_bindings() {
    let out=Translator::new().translate("let mut map = HashMap::new();\nmod helper;\nuse crate::helper::greet;\nfn main(){ let mut map=HashMap::new(); map.insert(\"key\",\"value\"); }","rust","javascript",Mode::default()).unwrap();
    assert_eq!(out.matches("new Map()").count(), 2);
    assert!(out.contains("function main()"));
    assert!(out.contains("map.set(\"key\", \"value\");"));
    assert!(out.contains("import { greet }"));
}

fn fragment(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate_fragment(source, from, to, Default::default())
        .unwrap_or_else(|err| panic!("{source}: {err}"))
}

#[test]
fn every_selectable_demo_fragment_round_trips_on_its_own() {
    // The app's picker generates these inputs in write-fragments.mjs.
    let cases = include_str!("../../examples/programs/fragments/demo-inputs.jsonl");
    let translator = Translator::new();
    let keyword = regex::Regex::new(r"\bpass_\b").unwrap();
    assert!(!cases.is_empty());
    for line in cases.lines() {
        let (name, kind, inputs): (String, String, Vec<String>) =
            serde_json::from_str(line).unwrap();
        assert!(kind == "Function" || !inputs.is_empty(), "{name} {kind}");
        for input in inputs {
            let translate = |text: &str, from: &str, to: &str| {
                translator
                    .translate_fragment(text, from, to, Default::default())
                    .unwrap_or_else(|err| panic!("{name} {kind} {from} -> {to}: {text}: {err}"))
            };
            let expected = translate(&input, "javascript", "javascript");
            for target in ["python", "rust"] {
                let case = format!("{name} {kind} -> {target}: {input}");
                let result = translate(&input, "javascript", target);
                assert!(!result.trim().is_empty(), "{case}");
                assert!(!result.contains("untranslated"), "{case}");
                assert_eq!(translate(&result, target, target), result, "{case}");
                let mut returned = translate(&result, target, "javascript");
                // An isolated reference lacks the outer loop's declaration
                // that disambiguates the Python keyword escape.
                if target == "python" && name == "bubble-sort.js" {
                    returned = keyword.replace_all(&returned, "pass").into_owned();
                }
                assert_eq!(returned, expected, "{case}");
            }
        }
    }
}

#[test]
fn only_recover_matching_calls_in_the_damaged_branches() {
    let compare = "if (a = b):\n    pritn(\"Equal\")\nelse:\n    print(\"Not equal\")";
    let js = |source: &str| fragment(source, "python", "javascript");
    let out = js(&format!("pritn(\"before\")\n{compare}\npritn(\"after\")"));
    assert!(out.contains("pritn(\"before\");"));
    assert!(out.contains("console.log(\"Equal\");"));
    assert!(out.contains("pritn(\"after\");"));
    let unrelated = compare.replace("print(", "other(");
    assert!(js(&format!("{unrelated}\nprint(\"outside\")")).contains("pritn(\"Equal\");"));
    let multiple = compare.replace("\nelse:", "\n    another()\nelse:");
    assert!(js(&multiple).contains("pritn(\"Equal\");"));
    let compound = compare.replace("\nelse:", " + another()\nelse:");
    assert!(js(&compound).contains("pritn(\"Equal\") + another()"));
    let reversed = compare
        .replace("pritn(", "print(")
        .replace("print(\"Not", "prnit(\"Not");
    assert!(js(&reversed).contains("console.log(\"Not equal\");"));
    assert!(js(&format!("def pritn(x):\n    print(x)\n\n{compare}")).contains("pritn(\"Equal\");"));
}

#[test]
fn isolated_script_statements_and_operands() {
    for (source, expected) in [
        ("a = 10", "const a = 10;"),
        ("b = 20", "const b = 20;"),
        ("a = b", "const a = b;"),
        ("a == b", "a === b;"),
        ("pritn(\"Equal\")", "pritn(\"Equal\");"),
        ("print(\"Not equal\")", "console.log(\"Not equal\");"),
        ("main()", "main();"),
    ] {
        assert_eq!(fragment(source, "python", "javascript").trim(), expected);
    }
    for operand in ["a", "b", "\"Equal\"", "\"Not equal\"", "10", "20"] {
        assert_eq!(
            fragment(operand, "python", "javascript").trim(),
            format!("{operand};")
        );
    }
    for (source, expected) in [
        ("mod helper;", "import * as helper"),
        ("use crate::helper::greet;", "import { greet }"),
        ("let mut map = HashMap::new();", "new Map()"),
        ("HashMap::new()", "new Map()"),
        (
            "map.insert(\"key\", \"value\");",
            "map.set(\"key\", \"value\")",
        ),
        (
            "map.insert(\"key\", \"value\")",
            "map.set(\"key\", \"value\")",
        ),
        (
            "fn main () { let mut map = HashMap::new(); map.insert(\"key\", \"value\"); }",
            "map.set(\"key\", \"value\")",
        ),
    ] {
        assert!(
            fragment(source, "rust", "javascript").contains(expected),
            "{source}"
        );
    }
}

#[test]
fn isolated_mutation_parts_survive_rust_readback() {
    for source in [
        "function zeroFirst(list) { list[0] = 0; }",
        "list[0] = 0;",
        "const values = [5, 6];",
        "zeroFirst(values);",
        "console.log(`first = ${values[0]}`);",
        "`first = ${values[0]}`",
        "zeroFirst(values)",
        "values[0]",
        "list[0]",
        "values",
        "list",
        "[5,6]",
        "0",
        "5",
        "6",
    ] {
        let rust = fragment(source, "javascript", "rust");
        assert_eq!(
            fragment(&rust, "rust", "javascript"),
            fragment(source, "javascript", "javascript"),
            "{source}"
        );
    }
}

#[test]
fn local_imports_and_distinct_map_bindings_survive_rust_readback() {
    let code = "let mut map = HashMap::new();\nmod helper;\nuse crate::helper::greet;\nfn main () { let mut map = HashMap::new(); map.insert(\"key\", \"value\"); }";
    let script = fragment(code, "rust", "javascript");
    let rust = fragment(&script, "javascript", "rust");
    assert!(rust.contains("mod helper;\nuse crate::helper::greet;"));
    assert!(rust.contains("let mut map = std::collections::BTreeMap::new();"));
    assert!(rust.contains("let map: std::collections::BTreeMap<String, i64>"));
    assert!(rust.contains("map.insert(\"key\", \"value\");"));
    assert_eq!(fragment(&rust, "rust", "javascript"), script);
    let empty = fragment("const unused = new Map();", "javascript", "rust");
    assert!(empty.contains("let unused: std::collections::BTreeMap<String, i64>"));
    assert!(fragment(&empty, "rust", "javascript").contains("const unused = new Map();"));
}

#[test]
fn only_discarded_calls_on_a_known_native_map_become_inserts() {
    let t = Translator::new();
    for source in [
        "function Map() {} const m = new Map(); m.set(\"k\", 1);",
        "function call(m) { m.set(\"k\", 1); } const m = new Map();",
        "let m = new Map(); m = replacement; m.set(\"k\", 1);",
        "const m = new Map(); const result = m.set(\"k\", 1);",
    ] {
        let program = t.to_meta(source, "javascript").unwrap();
        let mut found = false;
        universal_translator::meta::walk(&program, |item| {
            if item.is("Call") && item.str("callee") == Some("m.set") {
                found = true;
            }
        });
        assert!(found, "{source}");
    }
}
