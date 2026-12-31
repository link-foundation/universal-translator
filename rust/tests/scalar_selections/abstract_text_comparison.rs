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
                bash.contains(r#"ut_scalar_compare "$a" "$b""#)
                    && bash.contains(&format!("REPLY {operator} 0"))
                    && !bash.contains("$(ut_scalar_compare"),
                "{bash}"
            );
        }
    }
}

#[test]
fn bash_uses_quoted_equality_for_guarded_text_indices() {
    let translator = Translator::new();
    let source = r#"const words = ["*", "two words", "", "é"];
let i = 0;
while (i < words.length && words[i] !== "x") {
    i++;
}
while (i > 0 && words[i - 1] === "é") {
    i--;
}
console.log(i);
"#;
    let original = translator.to_meta(source, "javascript").unwrap();
    let bash = translator
        .translate(source, "javascript", "bash", Mode::default())
        .unwrap();
    assert!(
        bash.contains(r#"builtin test "${words[i]}" != 'x'"#),
        "{bash}"
    );
    assert!(bash.contains(" = 'é'"), "{bash}");
    let back = translator.to_meta(&bash, "bash").unwrap();
    assert!(universal_translator::meta::same_meaning(&original, &back));
    for change in ["!= x", "< 'x'", "!= 'x' 'extra'", "!='x'"] {
        assert!(
            translator
                .to_meta(&bash.replace("!= 'x'", change), "bash")
                .is_err()
        );
    }
}

#[test]
fn bash_restores_integer_expansions_in_text_arguments() {
    let translator = Translator::new();
    let source = r#"const n = 42;
if ("42" === `${n}`) {
    console.log(`${n}`.length);
}
"#;
    let original = translator.to_meta(source, "javascript").unwrap();
    let bash = translator
        .translate(source, "javascript", "bash", Mode::default())
        .unwrap();
    let read = translator.to_meta(&bash, "bash").unwrap();
    assert!(
        universal_translator::meta::same_meaning(&original, &read),
        "{bash}"
    );
}

#[test]
fn bash_keeps_text_calls_inside_short_circuited_loop_tests() {
    let translator = Translator::new();
    let source = r#"function keep(value) { return value; }
let i = 0;
while (i < 2 && keep("two words\n") !== keep("two words")) {
  i = i + 1;
}
console.log(i);
"#;
    let original = translator.to_meta(source, "javascript").unwrap();
    let bash = translator
        .translate(source, "javascript", "bash", Mode::default())
        .unwrap();
    assert!(bash.contains("} && {"), "{bash}");
    assert!(!bash.contains("$(ut_scalar_compare"), "{bash}");
    let read = translator.to_meta(&bash, "bash").unwrap();
    assert!(
        universal_translator::meta::same_meaning(&original, &read),
        "{bash}"
    );
}

#[test]
fn bash_keeps_text_commands_in_the_selected_elif_test() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/401.json")).unwrap();
    let translator = Translator::new();
    let source = task["source"].as_str().unwrap();
    let original = translator.to_meta(source, "javascript").unwrap();
    let bash = translator
        .translate(source, "javascript", "bash", Mode::default())
        .unwrap();
    assert!(bash.contains("elif {"), "{bash}");
    let read = translator.to_meta(&bash, "bash").unwrap();
    assert!(
        universal_translator::meta::same_meaning(&original, &read),
        "{bash}"
    );
}

#[test]
fn bash_restores_saved_call_results_in_array_literals() {
    let source = r#"inc() {
    local n=$1
    REPLY=$((n + 1)); return
}
inc 1
REPLY_1="$REPLY"
inc 2
REPLY_2="$REPLY"
numbers=("$REPLY_1" "$REPLY_2")
echo "${numbers[0]}"
echo "${numbers[1]}"
"#;
    let js = Translator::new()
        .translate(source, "bash", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("const numbers = [inc(1), inc(2)];"), "{js}");
    assert!(!js.contains("REPLY"), "{js}");
}
