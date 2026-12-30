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

#[test]
fn discard_unread_counters_and_name_anonymous_ones_without_capture() {
    let t = Translator::new();
    let source = "word = \"\"\nfor index in range(3):\n    word += \"a\"\nprint(word)\n";
    let kova = t
        .translate(source, "python", "kova", Mode::default())
        .unwrap();
    assert!(kova.contains("for _ in i64(0)..<3"), "{kova}");
    assert!(same_meaning(
        &t.to_meta(source, "python").unwrap(),
        &t.to_meta(&kova, "kova").unwrap()
    ));
    let native = kova
        .lines()
        .filter(|line| !line.contains("// Universal Translator unused counter: "))
        .collect::<Vec<_>>()
        .join("\n")
        .replace("word", "kova_unused0");
    let back = t
        .translate(&native, "kova", "python", Mode::default())
        .unwrap();
    assert!(back.contains("for kova_unused1 in range(3)"), "{back}");
    assert!(back.contains("print(kova_unused0)"), "{back}");
}
