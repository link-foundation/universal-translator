use super::{Translator, read_back, translate};

#[test]
fn prints_whole_bash_reals_with_their_type_intact() {
    let source = "console.log(3.75);\nconsole.log(-40.0);\nconsole.log(100.0);\nconsole.log(0.0);\nconsole.log(-0.0);\n";
    let written = translate(source, "javascript", "bash");
    assert!(written.contains("printf '%.0f\\n' -40.0"), "{written}");
    assert!(written.contains("printf '%.0f\\n' -0.0"), "{written}");
    read_back(source, "bash");
    let translator = Translator::new();
    for argument in [
        "",
        "- 3.0",
        "3.5",
        "1.0 2.0",
        "\"$x\"",
        "1.00000000000000001",
        "9007199254740992.0",
    ] {
        let input = format!("printf '%.0f' {argument}");
        assert!(translator.to_meta(&input, "bash").is_err(), "{input}");
    }
}
