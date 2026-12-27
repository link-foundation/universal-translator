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
