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
fn rust_based_integer_suffixes() {
    let source = r#"fn main(){println!("{}", 0x_2a_i64);println!("{}", 0b10__10usize);println!("{}", 0o7_);}"#;
    assert_eq!(
        Translator::new()
            .translate(source, "rust", "python", Mode::default())
            .unwrap(),
        "print(42)\nprint(10)\nprint(7)\n"
    );
}

#[test]
fn reads_grouped_decimals_without_consuming_type_suffixes_or_quotes() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "java",
            "public class Main {public static void main(String[] args) {System.out.println(1__234_567L);}}",
        ),
        ("kotlin", "fun main(){println(1__234_567L)}"),
        (
            "csharp",
            "using System; class Program {public static void Main(){Console.WriteLine(1__234_567L);}}",
        ),
        (
            "cpp",
            "#include <iostream>\nint main(){std::cout << 1'234'567LL << std::endl;return 0;}",
        ),
        ("ruby", "puts 1_234_567"),
        ("php", "<?php echo 1_234_567, \"\\n\";"),
        ("crystal", "puts 1_234_567_i64"),
        ("elixir", "IO.puts 1_234_567"),
    ] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "print(1234567)\n",
            "{language}"
        );
    }
}

#[test]
fn invalid_digits_separators_prefixes_and_inexact_integers() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "java",
            "public class Main {public static void main(String[] args) {System.out.println(1_L);}}",
        ),
        ("kotlin", "fun main(){println(1_)}"),
        ("ruby", "puts 1__2"),
        ("php", "<?php echo 1__2, \"\\n\";"),
        ("ruby", "puts 9_007_199_254_740_993"),
        (
            "cpp",
            "#include <iostream>\nint main(){std::cout << 1''2 << std::endl;return 0;}",
        ),
        ("go", "func main(){fmt.Println(089)}"),
        ("go", "func main(){fmt.Println(0b102)}"),
        ("go", "func main(){fmt.Println(0400000000000000001)}"),
        ("javascript", "console.log(0x_ff);"),
        ("python", "print(0o1__2)"),
        ("rust", "fn main(){let x=0O7;}"),
        ("rust", "fn main(){let x=0x_i64;}"),
        ("rust", "fn main(){let x=0b102usize;}"),
        ("rust", "fn main(){let x=0x1i64foo;}"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}

#[test]
fn reads_back_scalar_positions_computed_from_wide_parsed_integers() {
    use universal_translator::translator::meaning_difference;
    let runtime: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/runtime-operations.json")).unwrap();
    let mut source = String::new();
    for (kind, name, family) in [
        (
            "ParseIntegerRadix",
            "ut_parse_integer_radix",
            "integer radix",
        ),
        ("TextItem", "ut_scalar_at", "Unicode scalar"),
        ("TextSlice", "ut_scalar_slice", "Unicode scalar"),
    ] {
        let body = runtime["javascript"][kind]
            .as_str()
            .unwrap()
            .replace("@NAME@", name);
        source.push_str(&format!(
            "// Universal Translator {family} operation: {name}\n{body}\n"
        ));
    }
    source.push_str(
        r#"const n = ut_parse_integer_radix("1", 10);
console.log(ut_scalar_at("a😀c", n));
console.log(ut_scalar_slice("a😀c", n, 3));"#,
    );
    let translator = Translator::new();
    let meta = translator.to_meta(&source, "javascript").unwrap();
    for target in ["csharp", "csharp@5", "kotlin"] {
        let written = translator
            .translate(&source, "javascript", target, Mode::default())
            .unwrap();
        let (index, bounds) = if target == "kotlin" {
            ("index: Number", "start: Number, end: Number")
        } else {
            ("long index", "long start, long end")
        };
        assert!(
            written.contains(index) && written.contains(bounds),
            "{written}"
        );
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&written, target).unwrap()),
            None,
            "{target}"
        );
    }
}

#[test]
fn nested_radix_operations_require_exact_adapters() {
    use universal_translator::translator::meaning_difference;
    let runtime: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/runtime-operations.json")).unwrap();
    let helper = |kind: &str, name: &str| {
        let body = runtime["javascript"][kind]
            .as_str()
            .unwrap()
            .replace("@NAME@", name);
        format!("// Universal Translator integer radix operation: {name}\n{body}")
    };
    let source = format!(
        "{}\n{}\nconsole.log(ut_format_integer_radix(ut_parse_integer_radix(\"-0xff\", 0), 19));",
        helper("ParseIntegerRadix", "ut_parse_integer_radix"),
        helper("FormatIntegerRadix", "ut_format_integer_radix")
    );
    let translator = Translator::new();
    let meta = translator.to_meta(&source, "javascript").unwrap();
    for target in [
        "elixir",
        "crystal",
        "matlab",
        "gml",
        "ada",
        "fortran",
        "pascal",
        "lua",
        "lua@5.1",
        "r",
        "go",
        "python",
        "rust",
        "typescript",
        "english",
        "c",
        "objc",
        "cpp",
        "java",
        "java@1.4",
        "csharp",
        "csharp@5",
        "kotlin",
        "ruby",
        "perl",
        "vb",
        "swift",
        "swift@1",
        "scala",
        "scala@2.9",
        "groovy",
        "dart",
        "d",
        "nim",
        "julia",
        "zig",
        "php",
        "bash",
        "lean",
        "agda",
        "rocq",
        "arm64",
        "nasm",
        "gas",
        "cil",
        "jvm",
        "llvm",
        "wat",
    ] {
        let written = translator
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap();
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&written, target).unwrap()),
            None,
            "{target}"
        );
    }
    let collision = "function utIntegerParse(first, second) { return first + second; }";
    let occupied = translator
        .to_meta(&format!("{collision}\n{source}"), "javascript")
        .unwrap();
    let bash = translator
        .from_meta(&occupied, "bash", Some("javascript"), Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&occupied, &translator.to_meta(&bash, "bash").unwrap()),
        None
    );
    let changed = bash.replace("abcdefghijklmnopqrstuvwxyz", "bacdefghijklmnopqrstuvwxyz");
    assert!(
        meaning_difference(&occupied, &translator.to_meta(&changed, "bash").unwrap()).is_some()
    );
    let labelled = source.clone()
        + "\nconst n = 255;\nconst label = `hex ${ut_format_integer_radix(n, 16)}`;\nconsole.log(label);";
    let combined = translator.to_meta(&labelled, "javascript").unwrap();
    let zig = translator
        .from_meta(&combined, "zig", Some("javascript"), Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&combined, &translator.to_meta(&zig, "zig").unwrap()),
        None
    );
    let wrapper = format!(
        "{}\nfunction numeral(text, base) {{ return ut_parse_integer_radix(text, base); }}\nconsole.log(numeral(\"1fffffffffffff\", 16));",
        helper("ParseIntegerRadix", "ut_parse_integer_radix")
    );
    let meta_wrapper = translator.to_meta(&wrapper, "javascript").unwrap();
    for (target, formatter) in [("lua@5.1", "string.format"), ("r", "base::sprintf")] {
        let written = translator
            .translate(&wrapper, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains(&format!("{formatter}(\"%.0f\", value)")));
        assert_eq!(
            meaning_difference(
                &meta_wrapper,
                &translator.to_meta(&written, target).unwrap()
            ),
            None,
            "{target}"
        );
        if let Ok(changed) = translator.to_meta(&written.replace("%.0f", "%.1f"), target) {
            assert!(meaning_difference(&meta_wrapper, &changed).is_some());
        }
    }
    for target in ["csharp", "csharp@5", "kotlin"] {
        let written = translator
            .from_meta(&meta_wrapper, target, Some("javascript"), Mode::default())
            .unwrap();
        let signature = if target == "kotlin" {
            "fun numeral(text: String, base: Long): Long"
        } else {
            "static long Numeral("
        };
        assert!(written.contains(signature), "{written}");
        assert_eq!(
            meaning_difference(
                &meta_wrapper,
                &translator.to_meta(&written, target).unwrap()
            ),
            None,
            "{target}"
        );
    }
    assert!(
        translator
            .from_meta(&meta, "sql", Some("javascript"), Mode::default())
            .is_err()
    );
    assert!(
        translator
            .to_meta(&source.replacen("9007199254740991", "50", 1), "javascript")
            .is_err()
    );
}

#[test]
fn reads_decimal_real_syntax_and_f64_suffixes() {
    for (from, source) in [
        ("javascript", "console.log(125.e-2 + .5 + 2.);"),
        ("typescript", "console.log(125.e-2 + .5 + 2.);"),
        ("python", "print(125.e-2 + .5 + 2.)"),
        ("go", "func main(){fmt.Println(125.e-2 + .5 + 2.)}"),
        (
            "rust",
            r#"fn main(){println!("{}",1.2_5_f64 + 5e-1f64 + 2f64);}"#,
        ),
    ] {
        assert_eq!(
            Translator::new()
                .translate(source, from, "python", Mode::default())
                .unwrap(),
            "print(1.25 + 0.5 + 2.0)\n"
        );
    }
}

#[test]
fn rounds_go_hexadecimal_reals_once_including_midpoints() {
    let translator = Translator::new();
    let read = |literal: &str| {
        translator.translate(
            &format!("func main(){{fmt.Println({literal})}}"),
            "go",
            "python",
            Mode::default(),
        )
    };
    for (literal, decimal) in [
        ("0x_1.f_4p+0_4", "31.25"),
        ("0X.8P+0", "0.5"),
        ("0x1.p+2", "4.0"),
        ("0x1p-4", "0.0625"),
        ("0x1.00000000000008p0", "1.0"),
        ("0x1.0000000000000801p0", "1.0000000000000002"),
        ("0x1.00000000000018p0", "1.0000000000000004"),
        ("0x0p+4000", "0.0"),
    ] {
        assert_eq!(
            read(literal).unwrap(),
            format!("print({decimal})\n"),
            "{literal}"
        );
    }
    for value in [
        "0x_1._fp0",
        "0x.p1",
        "0x.1_p2",
        "0x_1.2",
        "0x_1.2p",
        "0x1p_2",
        "0x1p1024",
        "0x1p+2_",
    ] {
        assert!(read(value).is_err(), "{value}");
    }
}

#[test]
fn rust_member_names_are_not_decimal_exponents() {
    use universal_translator::formal::{languages::language_syntax, lexer::tokenize};
    let syntax = language_syntax("rust").unwrap();
    let tokens = tokenize("125.e2", &syntax).unwrap();
    let values = tokens
        .iter()
        .take(3)
        .map(|t| t.value.as_str())
        .collect::<Vec<_>>();
    assert_eq!(values, ["125", ".", "e2"]);
}

#[test]
fn fortran_constant_arguments_use_integer_kind_eight() {
    let source = "function echo(n) { return n; } console.log(echo(0 - 100), echo((14 * 25173 + 13849) % 65536));";
    let written = Translator::new()
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(written.contains("echo(0_8 - 100_8)"));
    assert!(written.contains("echo(mod(14_8 * 25173_8 + 13849_8, 65536_8))"));
}

#[test]
fn bitwise_precedence_between_comparisons_and_shifts() {
    let t = Translator::new();
    let src = r#"fn main() { println!("{}", 1 | 2 ^ 3 & 4 << 1 == 3); }"#;
    for id in ["rust", "rattle"] {
        let tree = t.to_meta(src, id).unwrap();
        let expr = tree.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap();
        assert_eq!(expr.str("operator"), Some("equal"));
        let mut part = expr.node("left").unwrap();
        for op in ["bitOr", "bitXor", "bitAnd", "bitShiftLeft"] {
            assert_eq!(part.str("operator"), Some(op));
            part = part.node("right").unwrap();
        }
        let out = t.translate_with(src, id, id, Default::default()).unwrap();
        assert_eq!(
            t.translate_with(&out, id, id, Default::default()).unwrap(),
            out
        );
        let source = r#"fn main() { println!("{}", 1 | 2); }"#;
        let meta = t.to_meta(source, id).unwrap();
        let err = t
            .from_meta(&meta, "python", Some(id), Mode::default())
            .unwrap_err();
        assert!(err.to_string().contains("integer-bitwise"), "{err}");
        // Direct Rust translation also has a separate Python module writer.
        let direct = t.translate_with(source, id, "python", Default::default());
        if id == "rust" {
            assert!(direct.unwrap().contains("1 | 2"));
        } else {
            assert!(direct.unwrap_err().to_string().contains("integer-bitwise"));
        }
    }
}

#[test]
fn multiline_binary_operators_keep_precedence_and_statement_boundaries() {
    let t = Translator::new();
    let code = r#"fn main() {
    let sum = 1
        + 2 *
          3;
    let good = sum == 7
        && sum
        > 0;
    println!("{}", good);
}"#;
    let flat = code.lines().map(str::trim).collect::<Vec<_>>().join(" ");
    for id in ["rust", "rattle"] {
        let translate = |s: &str| t.translate_with(s, id, id, Default::default()).unwrap();
        let out = translate(code);
        assert_eq!(out, translate(&flat));
        assert_eq!(translate(&out), out);
    }
}

#[test]
fn uses_octal_for_leading_zero_c_family_integers_only() {
    let translator = Translator::new();
    for from in ["c", "cpp", "objc"] {
        let parse = |digits: &str| {
            translator.translate(
                &format!("int main(){{int x={digits}; double y=010.5;return 0;}}"),
                from,
                "python",
                Mode::default(),
            )
        };
        assert_eq!(parse("010").unwrap(), "x = 8\ny = 10.5\n");
        assert!(
            parse("01777777777777777777777")
                .unwrap()
                .contains("18446744073709551615")
        );
        assert!(parse("018").is_err());
        assert!(parse("02000000000000000000000").is_err());
    }
}

#[test]
fn wide_integer_suffixes_and_kotlin_indices_preserve_values() {
    let translator = Translator::new();
    for (language, source) in [
        ("groovy", "println(4294967296L)"),
        (
            "d",
            "import std.stdio; void main() { writeln(4294967296L); }",
        ),
    ] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "print(4294967296)\n"
        );
    }
    let source = r"fun main() {
  val a = longArrayOf(4294967296L)
  val b = LongArray(Math.toIntExact(1L)) { 0L }
  b[Math.toIntExact(0L)] = a[Math.toIntExact(0L)]
  println(b[Math.toIntExact(0L)])
}";
    assert_eq!(
        translator
            .translate(source, "kotlin", "python", Mode::default())
            .unwrap(),
        "a = [4294967296]\nb = [0] * 1\nb[0] = a[0]\nprint(b[0])\n"
    );
}

#[test]
fn qualifies_wide_fortran_operands_and_avoids_the_fraction_intrinsic() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    let source = "function fraction(n) { return n > 140737488355328; } console.log(fraction(4000000000000000));";
    let written = t
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(
        written.contains("fraction_(4000000000000000_8)"),
        "{written}"
    );
    assert!(written.contains("n > 140737488355328_8"), "{written}");
    assert_eq!(
        meaning_difference(
            &t.to_meta(source, "javascript").unwrap(),
            &t.to_meta(&written, "fortran").unwrap()
        ),
        None
    );
}
