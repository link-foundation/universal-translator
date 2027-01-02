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
