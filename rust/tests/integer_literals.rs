//! Mirror of js/tests/integer-literals.test.js.
use universal_translator::{Mode, Translator};

#[test]
fn explicit_integer_bases_and_go_leading_zeroes() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "go",
            "func main(){fmt.Println(010 + 0_7 + 0O_11 + 0b1_0 + 0X_fF)}",
        ),
        (
            "javascript",
            "console.log(0O10 + 7 + 0o11 + 0B1_0 + 0xf_F);",
        ),
        (
            "typescript",
            "console.log(0o10 + 7 + 0O11 + 0B1_0 + 0Xf_F);",
        ),
        ("python", "print(0o_10 + 7 + 0O11 + 0b1_0 + 0X_fF)"),
        (
            "rust",
            r#"fn main(){println!("{}", 0o10 + 7 + 0o11 + 0b1_0 + 0x_fF);}"#,
        ),
    ] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "print(8 + 7 + 9 + 2 + 255)\n"
        );
    }
    let go = |source| {
        translator
            .translate(source, "go", "python", Mode::default())
            .unwrap()
    };
    assert_eq!(
        go("func main(){var (n = -010); a:=[010]int{1};fmt.Println(n+len(a))}"),
        "n = -8\na = [0] * 8\na[0] = 1\nprint(n + len(a))\n"
    );
    assert_eq!(
        go("func main(){fmt.Println(010.5 + 010e1)}"),
        "print(10.5 + 100.0)\n"
    );
}

#[test]
fn invalid_digits_separators_prefixes_and_inexact_integers() {
    let translator = Translator::new();
    for (language, source) in [
        ("go", "func main(){fmt.Println(089)}"),
        ("go", "func main(){fmt.Println(0b102)}"),
        ("go", "func main(){fmt.Println(0400000000000000001)}"),
        ("javascript", "console.log(0x_ff);"),
        ("python", "print(0o1__2)"),
        ("rust", "fn main(){let x=0O7;}"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}
