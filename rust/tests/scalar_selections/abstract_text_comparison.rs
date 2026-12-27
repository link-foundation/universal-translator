use universal_translator::{Mode, Translator};

#[test]
fn abstract_text_comparisons_use_values_while_native_c_keeps_pointers() {
    let translator = Translator::new();
    for operator in ["==", "!="] {
        let source = format!(
            r#"#include <stdio.h>
int main(void) {{
    const char *a = "same";
    const char *b = "same";
    printf("%d\n", a {operator} b);
    return 0;
}}"#
        );
        let concrete = translator.to_meta(&source, "c").unwrap();
        let tree = concrete.to_ast();
        for (meta, from) in [(&concrete, None), (&tree, Some("c"))] {
            let code = translator
                .from_meta(meta, "c", from, Mode::default())
                .unwrap();
            assert!(code.contains(&format!("a {operator} b")), "{code}");
        }
        for target in ["c", "cpp", "objc"] {
            let code = translator
                .from_meta(&tree, target, None, Mode::default())
                .unwrap();
            assert!(
                code.contains(&format!("ut_scalar_compare(a, b) {operator} 0")),
                "{code}"
            );
            let read = translator.to_meta(&code, target).unwrap();
            let statements = read.node("main").unwrap().node_list("statements");
            let value = statements.last().unwrap().node("value").unwrap();
            assert!(value.node("left").unwrap().is("TextCompare"));
            let bash = translator
                .translate(&code, target, "bash", Mode::default())
                .unwrap();
            assert!(
                bash.contains(&format!(r#"ut_scalar_compare "$a" "$b") {operator} 0"#)),
                "{bash}"
            );
        }
    }
}
