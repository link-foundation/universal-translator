//! Brace placement and indent width. The JavaScript twin is
//! js/tests/style.test.js.

use universal_translator::{Braces, Indent, Options, Style, Translator};

const SIGN: &str =
    "function sign(a) {\n  if (a > 0) {\n    return 1;\n  } else {\n    return 0;\n  }\n}\n";

fn options(braces: Option<Braces>, indent: Option<Indent>) -> Options {
    Options {
        style: Style { braces, indent },
        ..Options::default()
    }
}

#[test]
fn preserves_verified_runtime_definitions_when_styling_user_code() {
    let source = "function scale(x) {\n    return x * 2;\n}\nconsole.log(scale(21));\n";
    let translator = Translator::new();
    for target in ["r", "agda"] {
        for indent in [None, Some(Indent::Spaces(3))] {
            let translation = translator
                .translate_partial(source, "javascript", target, options(None, indent), false)
                .unwrap();
            assert!(translation.errors.is_empty());
            translator.to_meta(&translation.text, target).unwrap();
            if target == "r" && indent.is_some() {
                assert!(translation.text.contains("\n   return("));
            }
        }
    }
}

#[test]
fn keeps_generated_library_and_query_templates_readable_in_styled_demos() {
    let translator = Translator::new();
    let sieve = include_str!("../../examples/programs/sieve-of-eratosthenes.js");
    for (target, demo) in [
        ("c", sieve),
        ("objc", sieve),
        (
            "rocq",
            include_str!("../../examples/programs/temperature-conversion.js"),
        ),
        (
            "sql",
            include_str!("../../examples/programs/mutual-recursion.js"),
        ),
    ] {
        for indent in [None, Some(Indent::Spaces(3))] {
            let translation = translator
                .translate_partial(
                    &format!("\n{demo}"),
                    "javascript",
                    target,
                    options(None, indent),
                    false,
                )
                .unwrap();
            assert!(translation.errors.is_empty());
            translator.to_meta(&translation.text, target).unwrap();
        }
    }
}

#[test]
fn puts_each_opening_brace_of_csharp_on_a_line_of_its_own() {
    let translation = Translator::new()
        .translate_partial(
            SIGN,
            "javascript",
            "csharp",
            options(Some(Braces::NextLine), None),
            false,
        )
        .unwrap();
    assert!(
        translation.text.contains(
            &[
                "    static int Sign(int a)",
                "    {",
                "        if (a > 0)",
                "        {",
                "            return 1;",
                "        }",
                "        else",
                "        {",
                "            return 0;",
                "        }",
                "    }",
            ]
            .join("\n")
        )
    );
    // Structural delimiters share their region; nested returns stay separate.
    let regions: &[(&[usize], &[usize])] = &[
        (&[0, 6], &[2, 3, 12]),
        (&[1, 3, 5], &[4, 5, 7, 8, 9, 11]),
        (&[2], &[6]),
        (&[4], &[10]),
    ];
    let mut expected: Vec<_> = regions
        .iter()
        .flat_map(|(sources, targets)| {
            sources
                .iter()
                .flat_map(|source| targets.iter().map(move |target| (*source, *target)))
        })
        .collect();
    expected.sort_unstable();
    assert_eq!(translation.line_map, expected);
}

#[test]
fn indents_javascript_by_two_spaces_and_rust_by_a_tab() {
    let translator = Translator::new();
    let wide = SIGN.replace("  ", "    ");
    let two = translator
        .translate_partial(
            &wide,
            "javascript",
            "javascript",
            options(None, Some(Indent::Spaces(2))),
            false,
        )
        .unwrap();
    assert_eq!(two.text, SIGN);
    let tab = translator
        .translate_with(SIGN, "javascript", "rust", options(None, Some(Indent::Tab)))
        .unwrap();
    assert_eq!(
        tab,
        "fn sign(a: i64) -> i64 {\n\tif a > 0 {\n\t\treturn 1;\n\t} else {\n\t\treturn 0;\n\t}\n}\n\nfn main() {\n}\n"
    );
}

#[test]
fn indents_blocks_without_braces_and_leaves_their_lines_alone() {
    let python = Translator::new()
        .translate_partial(
            SIGN,
            "javascript",
            "python",
            options(Some(Braces::NextLine), Some(Indent::Spaces(3))),
            false,
        )
        .unwrap();
    assert_eq!(
        python.text,
        "def sign(a):\n   if a > 0:\n      return 1\n   else:\n      return 0\n"
    );
}

#[test]
fn rejects_styles_a_language_cannot_be_written_in() {
    let error = Translator::new()
        .translate_partial(
            SIGN,
            "javascript",
            "go",
            options(Some(Braces::NextLine), None),
            false,
        )
        .err()
        .unwrap();
    assert_eq!(
        error.to_string(),
        "Go needs the opening brace on the line of its statement"
    );
    assert_eq!(
        "below".parse::<Braces>().err().unwrap(),
        r#"Unsupported brace style "below": same-line or next-line"#
    );
    assert_eq!(
        "0".parse::<Indent>().err().unwrap(),
        r#"Unsupported indent "0": a number of spaces from 1 to 16 or "tab""#
    );
    assert_eq!("16".parse::<Indent>(), Ok(Indent::Spaces(16)));
    assert!("+2".parse::<Indent>().is_err());
}

#[test]
fn spells_functions_variables_and_references_in_live_and_meta_output() {
    use universal_translator::formal::languages::Convention;

    let source = "function addOne(inputValue) {\n  return inputValue + 1;\n}\nconst valueHere = addOne(2);\nconsole.log(valueHere);\n";
    let names = Options {
        function_naming: Some(Convention::Pascal),
        variable_naming: Some("screaming-snake".parse().unwrap()),
        ..options(None, Some(Indent::Spaces(2)))
    };
    let target = "def AddOne(INPUT_VALUE):\n  return INPUT_VALUE + 1\nVALUE_HERE = AddOne(2)\nprint(VALUE_HERE)\n";
    let translator = Translator::new();
    assert_eq!(
        translator
            .translate_partial(source, "javascript", "python", names, false)
            .unwrap()
            .text,
        target
    );
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert_eq!(
        translator
            .from_meta_with(&meta, "python", Some("javascript"), names)
            .unwrap(),
        target
    );
    assert!("constructor".parse::<Convention>().is_err());
}

#[test]
fn keeps_distinct_declarations_when_spelling_would_merge_them() {
    let source = "const Test = 1; const test = 2; console.log(Test + test);";
    let names = Options {
        variable_naming: Some("screaming-snake".parse().unwrap()),
        ..Options::default()
    };
    let text = Translator::new()
        .translate_with(source, "javascript", "python", names)
        .unwrap();
    assert!(text.contains("print(utid_54_65_73_74 + utid_74_65_73_74)"));
}
