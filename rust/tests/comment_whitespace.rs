use universal_translator::formal::languages::language_syntax;
use universal_translator::formal::lexer::{TokenType, tokenize};
use universal_translator::layout::{Kind, Marks, layout_tokens};
use universal_translator::natural::natural_language_ids;
use universal_translator::translator::{language_ids, machine_target_ids};
use universal_translator::{Mode, Options, TextLayout, Translator, translate_comments};

fn options() -> Options {
    Options {
        comment_from: Some("english"),
        comment_language: Some("russian"),
        ..Options::default()
    }
}

#[test]
fn changing_comment_words_keeps_every_reader_familys_other_bytes() {
    let translator = Translator::new()
        .with_comment_translator(|text, _, _| Ok(text.replace("spaceprobe", "пробел")));
    for language in language_ids()
        .into_iter()
        .chain(machine_target_ids())
        .chain(natural_language_ids())
    {
        let canonical = translator
            .translate(
                "# spaceprobe\n\nn = 1\n# spaceprobe\nprint(n)\n",
                "python",
                language,
                Mode::ContextDependent,
            )
            .unwrap();
        let source = format!("\r\n{}\r\n", canonical.replace('\n', "\r\n"));
        assert_eq!(
            translator
                .translate_with(&source, language, language, options())
                .unwrap(),
            source.replace("spaceprobe", "пробел"),
            "{language}"
        );
        assert_eq!(
            translator
                .translate_comments(&source, language, Some("english"), "russian")
                .unwrap(),
            source.replace("spaceprobe", "пробел"),
            "{language}"
        );
    }
}

#[test]
fn partial_translations_through_every_reader_family_retain_the_source_layout() {
    let translator = Translator::new()
        .with_comment_translator(|text, _, _| Ok(text.replace("spaceprobe", "пробел")));
    for language in language_ids()
        .into_iter()
        .chain(natural_language_ids())
        .chain(machine_target_ids())
    {
        let canonical = translator
            .translate(
                "# spaceprobe\n\nprint(2)\n",
                "python",
                language,
                Mode::ContextDependent,
            )
            .unwrap();
        let header = if natural_language_ids().contains(&language) {
            ""
        } else {
            language_syntax(language).unwrap().header.unwrap_or("")
        };
        let source = format!(
            "{header}\r\n{}\r\n",
            canonical[header.len()..].replace('\n', "\r\n")
        );
        let result = translator
            .translate_partial(&source, language, language, options(), false)
            .unwrap();
        assert!(result.complete, "{language}");
        assert_eq!(
            result.text,
            source.replace("spaceprobe", "пробел"),
            "{language}"
        );
    }
}

#[test]
fn note_like_lines_inside_multiline_natural_literals_are_not_comments() {
    let source = "\r\nNote:\t number  \r\n\r\nWrite “first\nNote: number\nlast” and end the line.\r\nNote: sequence  \r\n";
    let expected = source
        .replace("Note:\t number", "Note:\t число")
        .replace("Note: sequence", "Note: последовательность");
    let translator = Translator::new();
    assert_eq!(
        translator
            .translate_with(source, "english", "english", options())
            .unwrap(),
        expected
    );
    let meta = translator.to_meta(&expected, "english").unwrap();
    let printed = meta
        .node("main")
        .unwrap()
        .nodes("statements")
        .into_iter()
        .find_map(|statement| statement.node("value"))
        .unwrap();
    assert_eq!(printed.str("value"), Some("first\nNote: number\nlast"));
}

#[test]
fn machine_strings_unicode_offsets_and_nested_comments_are_preserved() {
    let cases = [
        (
            "nasm",
            "\r\nlabel: db \"😀; number\", 0\t; number  \r\n",
            "\r\nlabel: db \"😀; number\", 0\t; число  \r\n",
        ),
        (
            "gas",
            ".asciz \"😀# number\" /* number */\t# sequence\r\n",
            ".asciz \"😀# number\" /* число */\t# последовательность\r\n",
        ),
        (
            "arm64",
            ".asciz \"😀// number\"\t// number\r\n",
            ".asciz \"😀// number\"\t// число\r\n",
        ),
        (
            "cil",
            ".method public void 'number//name'() { ldstr \"😀// number\" } // number\r\n",
            ".method public void 'number//name'() { ldstr \"😀// number\" } // число\r\n",
        ),
        (
            "jvm",
            "ldc \"😀; number\"\t; number\r\n",
            "ldc \"😀; number\"\t; число\r\n",
        ),
        (
            "llvm",
            "@x = constant [5 x i8] c\"; number\" ; number\r\n",
            "@x = constant [5 x i8] c\"; number\" ; число\r\n",
        ),
        (
            "wat",
            "(module (; number (; sequence ;) number ;) (data \"😀;; number\") ;; sequence\r\n)\r\n",
            "(module (; число (; последовательность ;) число ;) (data \"😀;; number\") ;; последовательность\r\n)\r\n",
        ),
    ];
    for (language, source, expected) in cases {
        assert_eq!(
            translate_comments(source, language, Some("english"), "russian").unwrap(),
            expected,
            "{language}"
        );
    }
    for (language, source) in [
        ("wat", "(;"),
        ("wat", "(; number (; sequence ;)"),
        ("cil", "/* number"),
    ] {
        assert!(
            translate_comments(source, language, Some("english"), "russian")
                .unwrap_err()
                .message
                .contains("Unterminated comment")
        );
    }
}

#[test]
fn adjacent_comment_openers_are_separate_from_compound_operators() {
    for (language, operator, comment) in [
        ("javascript", "+=", "/* number */"),
        ("sql", "<=", "-- number"),
        ("gas", "+", "/* number */"),
        ("cil", "=", "/* number */"),
    ] {
        let syntax = language_syntax(language).unwrap();
        let source = format!("{operator}{comment}\r\n");
        let chars: Vec<_> = source.chars().collect();
        let tokens = layout_tokens(&chars, &Marks::of(&syntax));
        let boundary = operator.chars().count();
        assert_eq!(tokens.len(), 2, "{language}");
        assert_eq!(tokens[0].kind, Kind::Operator);
        assert_eq!(tokens[1].kind, Kind::Comment);
        assert_eq!((tokens[0].start, tokens[0].end), (0, boundary));
        assert_eq!(
            (tokens[1].start, tokens[1].end),
            (boundary, chars.len() - 2)
        );
    }
    assert_eq!(
        translate_comments(
            ".long 1+/* number */2\r\n",
            "gas",
            Some("english"),
            "russian"
        )
        .unwrap(),
        ".long 1+/* число */2\r\n"
    );
    assert!(
        translate_comments("x =/* number", "cil", Some("english"), "russian")
            .unwrap_err()
            .message
            .contains("Unterminated comment")
    );
}

#[test]
fn sql_query_comments_and_whitespace_are_kept_in_place() {
    let source = "\r\n-- number\r\n\r\nSELECT age FROM people AS person; -- sequence\r\n\r\n";
    let expected = source
        .replace("number", "число")
        .replace("sequence", "последовательность");
    let result = Translator::new()
        .translate_partial(source, "sql", "sql", options(), false)
        .unwrap();
    assert_eq!(result.text, expected);
}

#[test]
fn maps_the_full_translated_nested_comment_inside_a_rust_function() {
    let prefix = "fn main() {\r\n  ";
    let comment = "/* π number /* sequence */\r\n   number */";
    let source = format!("{prefix}{comment}\t\r\n  println!(\"{{}}\", 1);\r\n}}\r\n");
    let translated = comment
        .replace("number", "число")
        .replace("sequence", "последовательность");
    let result = Translator::new()
        .translate_partial(&source, "rust", "rust", options(), false)
        .unwrap();
    assert!(result.complete);
    assert_eq!(result.text, source.replace(comment, &translated));
    assert!(result.region_map.iter().any(|pair| {
        pair.source.start == prefix.len()
            && pair.source.end == prefix.len() + comment.len()
            && pair.target.start == prefix.len()
            && pair.target.end == prefix.len() + translated.len()
    }));
}

#[test]
fn translated_statement_comments_stay_distinct_when_fortran_moves_main_first() {
    let source =
        "function f(x) {\n  /* number */ return x + 1;\n}\n/* sequence */ console.log(f(2));\n";
    let result = Translator::new()
        .translate_partial(
            source,
            "javascript",
            "fortran",
            Options {
                layout: TextLayout::Target,
                ..options()
            },
            false,
        )
        .unwrap();
    assert!(result.complete);
    assert!(
        result.text.find("! последовательность").unwrap() < result.text.find("! число").unwrap()
    );
    for (before, after) in [
        ("/* number */", "! число"),
        ("/* sequence */", "! последовательность"),
    ] {
        let mapped: Vec<_> = result
            .region_map
            .iter()
            .filter(|pair| &source[pair.source.start..pair.source.end] == before)
            .map(|pair| &result.text[pair.target.start..pair.target.end])
            .collect();
        assert_eq!(mapped, [after]);
    }
}

#[test]
fn nested_block_comments_follow_each_language_grammar() {
    for language in [
        "rust", "kotlin", "swift", "dart", "scala", "julia", "nim", "lean", "rocq",
    ] {
        let syntax = language_syntax(language).unwrap();
        let (open, close) = syntax.block_comment.unwrap();
        let source =
            format!("\r\n{open} number {open} sequence {close}\r\n  number {close}\t\r\n\r\n");
        let expected = source
            .replace("number", "число")
            .replace("sequence", "последовательность");
        assert_eq!(
            translate_comments(&source, language, Some("english"), "russian").unwrap(),
            expected,
            "{language}"
        );
        let tokens = tokenize(&source, &syntax).unwrap();
        let comment = tokens
            .iter()
            .find(|token| token.kind == TokenType::Comment)
            .unwrap();
        assert_eq!(
            comment.span,
            Some((
                source.find(open).unwrap() + open.len(),
                source.rfind(close).unwrap()
            )),
            "{language}"
        );
        assert_eq!(
            tokens
                .iter()
                .filter(|token| token.kind == TokenType::Comment)
                .count(),
            1,
            "{language}"
        );
        let tokens = layout_tokens(&source.chars().collect::<Vec<_>>(), &Marks::of(&syntax));
        assert_eq!(
            tokens
                .iter()
                .find(|token| token.kind == Kind::Comment)
                .unwrap()
                .end,
            source.rfind(close).unwrap() + close.len(),
            "{language}"
        );
        assert_eq!(
            tokens
                .iter()
                .filter(|token| token.kind == Kind::Comment)
                .count(),
            1,
            "{language}"
        );
        assert!(
            translate_comments(
                &format!("{open} number {open} sequence {close}"),
                language,
                Some("english"),
                "russian"
            )
            .unwrap_err()
            .message
            .contains("Unterminated comment"),
            "{language}"
        );
    }
    for language in ["javascript", "c", "cpp", "java", "csharp"] {
        assert_eq!(
            translate_comments(
                "/* number /* sequence */ number */",
                language,
                Some("english"),
                "russian"
            )
            .unwrap(),
            "/* число /* последовательность */ number */",
            "{language}"
        );
    }
}

#[test]
fn rocq_strings_inside_comments_hide_delimiters_but_other_grammars_do_not() {
    let source = "(* \"*)\" \"(*\" \"😀\"\"*)\" number (* sequence *) number *)";
    let expected = source
        .replace("number", "число")
        .replace("sequence", "последовательность");
    assert_eq!(
        translate_comments(source, "rocq", Some("english"), "russian").unwrap(),
        expected
    );
    let syntax = language_syntax("rocq").unwrap();
    let tokens = tokenize(source, &syntax).unwrap();
    assert_eq!(
        tokens
            .iter()
            .filter(|token| token.kind == TokenType::Comment)
            .count(),
        1
    );
    assert_eq!(
        layout_tokens(&source.chars().collect::<Vec<_>>(), &Marks::of(&syntax)).len(),
        1
    );
    assert!(
        translate_comments("(* \"number *)", "rocq", Some("english"), "russian")
            .unwrap_err()
            .message
            .contains("Unterminated comment")
    );
    assert_eq!(
        translate_comments("/* \" number */", "rust", Some("english"), "russian").unwrap(),
        "/* \" число */"
    );
}
