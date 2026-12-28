use universal_translator::meta::same_meaning;
use universal_translator::{Mode, Translator};

#[test]
fn appends_simple_text_suffixes_without_borrowing_the_receiver_twice() {
    let source = r#"left = "1"
right = "0"
left += right
left += "!"
left += left
n = 0
n += 1
print(left)
print(n)
"#;
    let translator = Translator::new();
    let kova = translator
        .translate(source, "python", "kova", Mode::default())
        .unwrap();
    assert!(kova.contains("left->append(right)"));
    assert!(kova.contains(r#"left->append("!")"#));
    assert!(kova.contains(r#"left = "${left}${left}""#));
    assert!(kova.contains("n = n + 1"));
    assert!(same_meaning(
        &translator.to_meta(source, "python").unwrap(),
        &translator.to_meta(&kova, "kova").unwrap()
    ));
    for call in [r#"left->append(right, "!")"#, "x = left->append(right)"] {
        let invalid = kova.replace("left->append(right)", call);
        assert!(
            translator
                .to_meta(&invalid, "kova")
                .unwrap_err()
                .to_string()
                .contains("append")
        );
    }
}
