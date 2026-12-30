use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn distinguish_character_bytes_and_promoted_integers() {
    let t = Translator::new();
    let source = r#"#include <iostream>
int main() {
    std::cout << (int)'a' << ' ' << (char)97 << '\n';
    std::cout << '\x41' << '\\' << '\'' << '\n';
    std::cout << (int)(char)(64 + 1) << std::endl;
    std::cout << sizeof(char) << " " << sizeof('a') << std::endl;
}"#;
    for to in ["javascript", "python", "rust", "wat"] {
        let report =
            check_equivalence(&t, (source, "cpp"), (None, to), Options::default()).unwrap();
        assert!(report.equivalent, "{to}: {:?}", report.differences);
    }
    assert!(
        t.translate(source, "cpp", "cpp", Mode::default())
            .unwrap()
            .contains(r"'\x41'")
    );
    for bad in [
        r"'\xff'",
        "'ab'",
        r"'\z'",
        "(char)128",
        "(char)next()",
        "(char)(32767 + 1)",
    ] {
        let changed = source.replace("(char)97", bad);
        assert!(
            t.translate(&changed, "cpp", "python", Mode::default())
                .is_err(),
            "{bad}"
        );
    }
}

#[test]
fn checks_every_call_before_using_scalar_indexing_for_a_byte() {
    let t = Translator::new();
    let source = r#"#include <iostream>
#include <string>
std::string mark(const std::string& tag, std::string word) {
    return tag[1] + word + '!';
}
int main() {
    std::cout << mark("xy", "red") << std::endl;
    std::cout << mark("ab水", "β") << std::endl;
}"#;
    for to in ["javascript", "python", "rust", "wat"] {
        let report =
            check_equivalence(&t, (source, "cpp"), (None, to), Options::default()).unwrap();
        assert!(report.equivalent, "{to}: {:?}", report.differences);
    }
    assert!(
        t.translate(source, "cpp", "cpp", Mode::default())
            .unwrap()
            .contains("tag[1]")
    );
    for other in [
        r#""a""#,
        r#""äb""#,
        r#""a水""#,
        r#""a\0b""#,
        r#""a\x62""#,
        "unknown()",
    ] {
        let changed = source.replace("\"ab水\"", other);
        assert!(
            t.translate(&changed, "cpp", "python", Mode::default())
                .is_err(),
            "{other}"
        );
    }
}

#[test]
fn keeps_integer_fields_distinct_from_bash_variable_names_and_text() {
    let t = Translator::new();
    let source = r#"#include <iostream>
int main() { int digit = 4; std::cout << digit << 2 << " " << 1 << std::endl; }"#;
    let report =
        check_equivalence(&t, (source, "cpp"), (None, "bash"), Options::default()).unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(report.translation.contains("$digit$((2))"));
}
