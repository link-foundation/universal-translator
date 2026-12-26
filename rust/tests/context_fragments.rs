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
