use universal_translator::{Mode, Translator, reconstruct_concrete};

#[test]
fn concrete_and_sequence_views_preserve_source_and_meaning() {
    let source =
        "// π\r\nconst x = 1;\r\nfunction plus(a) { return a + 1; }\r\nconsole.log(plus(x));\r\n";
    let translator = Translator::new();
    let program = translator.to_meta(source, "javascript").unwrap();
    assert_eq!(
        reconstruct_concrete(program.concrete().unwrap()).unwrap(),
        source
    );
    let function = program.nodes("functions")[0];
    assert!(function.layout().number("start").is_some());
    let ret = function.node("body").unwrap().nodes("statements")[0];
    assert_eq!(
        ret.node("value")
            .unwrap()
            .layout()
            .nodes("references")
            .len(),
        2
    );
    let sequence = program.to_sequence();
    let fields: Vec<_> = sequence
        .nodes("items")
        .into_iter()
        .filter_map(|item| item.str("field"))
        .collect();
    assert_eq!(
        fields,
        [
            "main.statements",
            "main.statements",
            "functions",
            "main.statements"
        ]
    );
    assert_eq!(sequence.to_dictionary(), program);
    let write = |node| {
        translator
            .from_meta(node, "python", Some("javascript"), Mode::default())
            .unwrap()
    };
    assert_eq!(write(&program), write(&sequence));
    assert!(program.to_ast().concrete().is_none());
}

#[test]
fn edition_names_and_comment_spans_survive_line_and_token_readers() {
    use universal_translator::formal::versions::versions_of;
    use universal_translator::translator::machine_target_ids;
    let t = Translator::new();
    let ids = ["english", "russian", "sql", "pascal"]
        .into_iter()
        .chain(machine_target_ids())
        .map(str::to_owned)
        .chain(
            versions_of("javascript")
                .into_iter()
                .map(|v| format!("javascript@{}", v.version)),
        );
    for id in ids {
        let written = if id == "sql" {
            "-- π 😀\nSELECT age FROM people;".to_owned()
        } else {
            t.translate(
                "// π 😀\nconst value = 5;\nconsole.log(value + 2);\n",
                "javascript",
                &id,
                Mode::default(),
            )
            .unwrap()
        };
        let input = written
            .trim_end()
            .replace("\r\n", "\n")
            .replace('\n', "\r\n")
            + "\r\n\t \r\n";
        let meta = t.to_meta(&input, &id).unwrap();
        let syntax = meta.concrete().unwrap();
        assert_eq!(syntax.str("language"), Some(id.as_str()));
        assert_eq!(reconstruct_concrete(syntax).unwrap(), input, "{id}");
        let comments: Vec<_> = syntax
            .nodes("children")
            .into_iter()
            .filter(|c| {
                c.str("type") == Some("comment")
                    && c.str("text").is_some_and(|s| s.contains("π 😀"))
            })
            .collect();
        assert_eq!(comments.len(), 1, "{id}");
        let comment = comments[0];
        assert!(
            syntax
                .nodes("productions")
                .iter()
                .any(|p| p.str("concept") == Some("Comment")
                    && p.number("start").unwrap() <= comment.number("start").unwrap()
                    && p.number("end").unwrap() >= comment.number("end").unwrap()),
            "{id}"
        );
    }
}

#[test]
fn separates_comment_ranges_across_a_statement_and_mixed_line_endings() {
    let t = Translator::new();
    for (id, input) in [
        ("javascript", "// π 😀\r\nconst value = 5;\n// 漢字 β"),
        (
            "english",
            "Note: π 😀\r\nCreate value_ with value 5.\nNote: 漢字 β",
        ),
        ("sql", "-- π 😀\r\nSELECT age FROM people;\n-- 漢字 β"),
    ] {
        let meta = t.to_meta(input, id).unwrap();
        let syntax = meta.concrete().unwrap();
        assert_eq!(reconstruct_concrete(syntax).unwrap(), input, "{id}");
        let comments: Vec<_> = syntax
            .nodes("children")
            .into_iter()
            .filter(|c| c.str("type") == Some("comment"))
            .collect();
        assert_eq!(comments.len(), 2, "{id}");
        let productions = syntax.nodes("productions");
        for (i, label) in ["π 😀", "漢字 β"].into_iter().enumerate() {
            let token = comments[i];
            let other = comments[1 - i];
            assert!(token.str("text").unwrap().contains(label), "{id}");
            assert!(
                productions.iter().any(|p| {
                    p.str("concept") == Some("Comment")
                        && p.number("start").unwrap() <= token.number("start").unwrap()
                        && p.number("end").unwrap() >= token.number("end").unwrap()
                        && (p.number("end").unwrap() <= other.number("start").unwrap()
                            || p.number("start").unwrap() >= other.number("end").unwrap())
                }),
                "{id}: {label}"
            );
        }
    }
}

#[test]
fn keeps_separate_comment_tokens_for_program_notes_and_statement_notes() {
    let source = "Note: π 😀\r\n\t \nNote: 漢字 β\r\n\nCreate value_ with value 5.";
    let program = Translator::new().to_meta(source, "english").unwrap();
    let comments: Vec<_> = program
        .concrete()
        .unwrap()
        .nodes("children")
        .into_iter()
        .filter(|child| child.str("type") == Some("comment"))
        .map(|child| {
            (
                child.str("text").unwrap(),
                child.number("start").unwrap(),
                child.number("end").unwrap(),
            )
        })
        .collect();
    assert_eq!(
        comments,
        [("Note: π 😀", 0., 13.), ("Note: 漢字 β", 18., 33.)]
    );
}

#[test]
fn blank_lines_between_machine_instructions_preserve_meaning_and_bytes() {
    let t = Translator::new();
    for id in universal_translator::translator::machine_target_ids() {
        let written = t
            .translate(
                "// π\nconst x = 1;\nconsole.log(x + 2);\n",
                "javascript",
                id,
                Mode::default(),
            )
            .unwrap();
        let spaced = written.replace('\n', "\r\n\t \n");
        let meta = t.to_meta(&spaced, id).unwrap();
        assert_eq!(
            reconstruct_concrete(meta.concrete().unwrap()).unwrap(),
            spaced,
            "{id}"
        );
        assert_eq!(
            meta.to_ast(),
            t.to_meta(&written, id).unwrap().to_ast(),
            "{id}"
        );
    }
}

#[test]
fn nested_comments_reference_exact_byte_ranges_on_line_readers() {
    let t = Translator::new();
    let source = "function plus(a) {\n  // π 😀\n  const value = 5;\n  // 漢字 β\n  return a + value;\n}\nconsole.log(plus(2));\n";
    for id in ["english"]
        .into_iter()
        .chain(universal_translator::translator::machine_target_ids())
    {
        let input = t
            .translate(source, "javascript", id, Mode::default())
            .unwrap()
            .replace("\r\n", "\n")
            .replace('\n', "\r\n");
        let program = t.to_meta(&input, id).unwrap();
        let block = program.nodes("functions")[0].node("body").unwrap();
        let syntax = program.concrete().unwrap();
        assert_eq!(reconstruct_concrete(syntax).unwrap(), input, "{id}");
        let layout = block.layout();
        for (i, label) in ["π 😀", "漢字 β"].into_iter().enumerate() {
            let token = syntax
                .nodes("children")
                .into_iter()
                .find(|child| {
                    child.str("type") == Some("comment")
                        && child.str("text").is_some_and(|text| text.contains(label))
                })
                .unwrap();
            let index = 2 * i;
            let statement = block.nodes("statements")[index];
            assert!(statement.is("Comment"), "{id}");
            let reference = layout
                .nodes("references")
                .into_iter()
                .find(|item| {
                    item.str("field") == Some("statements")
                        && item.number("index") == Some(index as f64)
                })
                .unwrap();
            for range in [&statement.layout(), reference] {
                assert_eq!(range.number("start"), token.number("start"), "{id}");
                assert_eq!(range.number("end"), token.number("end"), "{id}");
            }
        }
    }
}

#[test]
fn keeps_python2_encoding_header_out_of_declaration_comments() {
    let t = Translator::new();
    let header = "# -*- coding: utf-8 -*-";
    let body = "# π 😀\ndef inc(a):\n    return a + 1\n";
    for prefix in ["", "#!/usr/bin/python\n"] {
        let input = format!("{prefix}{header}\n{body}").replace('\n', "\r\n");
        let meta = t.to_meta(&input, "python@2").unwrap();
        assert_eq!(
            reconstruct_concrete(meta.concrete().unwrap()).unwrap(),
            input
        );
        let function = meta.nodes("functions")[0];
        let expected = if prefix.is_empty() {
            vec!["π 😀"]
        } else {
            vec!["!/usr/bin/python", "π 😀"]
        };
        assert_eq!(function.texts("comments"), expected);
        let layout = function.layout();
        let reference = layout
            .nodes("references")
            .into_iter()
            .find(|item| {
                item.str("field") == Some("comments")
                    && item.number("index") == Some((expected.len() - 1) as f64)
            })
            .unwrap();
        assert_eq!(
            reference.number("start"),
            Some(input.find("# π").unwrap() as f64)
        );
        let emit = |to| {
            t.from_meta(&meta, to, Some("python@2"), Mode::default())
                .unwrap()
        };
        assert_eq!(emit("python@2").matches(header).count(), 1);
        assert!(!emit("javascript").contains("coding: utf-8"));
    }
    for (prefix, id) in [("", "python@3"), ("# note\n", "python@2")] {
        let meta = t.to_meta(&format!("{prefix}{header}\n{body}"), id).unwrap();
        assert!(
            meta.nodes("functions")[0]
                .texts("comments")
                .iter()
                .any(|s| s == &header[2..])
        );
    }
}

#[test]
fn file_function_and_statement_comments_follow_their_owners() {
    let source = "// π 😀

function first(a) {
  return a + 1;
}
// 漢字 β
function plus(a) {
  const value = 5;
  return a + value;
}
// ثالث 🎲
console.log(plus(first(2)));";
    let t = Translator::new();
    for id in ["javascript", "fortran", "agda"]
        .into_iter()
        .chain(universal_translator::translator::machine_target_ids())
    {
        let input = t
            .translate(source, "javascript", id, Mode::default())
            .unwrap()
            .replace("\r\n", "\n")
            .replace('\n', "\r\n");
        let program = t.to_meta(&input, id).unwrap();
        assert_eq!(program.texts("comments"), ["π 😀"], "{id}");
        let functions = program.nodes("functions");
        assert!(functions[0].texts("comments").is_empty(), "{id}");
        assert_eq!(functions[1].texts("comments"), ["漢字 β"], "{id}");
        let main = program.node("main").unwrap();
        assert_eq!(
            main.nodes("statements")[0].str("text"),
            Some("ثالث 🎲"),
            "{id}"
        );
        let sequence = program.to_sequence();
        assert_eq!(
            reconstruct_concrete(sequence.concrete().unwrap()).unwrap(),
            input,
            "{id}"
        );
        let positions = sequence
            .nodes("items")
            .into_iter()
            .map(|item| {
                (
                    item.str("field").unwrap(),
                    item.number("index").unwrap() as usize,
                )
            })
            .collect::<Vec<_>>();
        let functions = [("functions", 0), ("functions", 1)];
        let statements = [("main.statements", 0), ("main.statements", 1)];
        let groups = if id == "fortran" {
            [statements, functions]
        } else {
            [functions, statements]
        };
        let expected = std::iter::once(("comments", 0))
            .chain(groups.into_iter().flatten())
            .collect::<Vec<_>>();
        assert_eq!(positions, expected, "{id}");
    }
}

#[test]
fn edits_one_repeated_comment_by_byte_range_in_the_sequence() {
    let input = "// π 😀
// π 😀

// π 😀
// π 😀
function plus(a) {
  // π 😀
  const value = 5;
  // π 😀
  return a + value;
}
console.log(plus(2));";
    let t = Translator::new();
    for id in ["javascript", "english", "agda"]
        .into_iter()
        .chain(universal_translator::translator::machine_target_ids())
    {
        let written = t
            .translate(input, "javascript", id, Mode::default())
            .unwrap()
            .replace("\r\n", "\n")
            .replace('\n', "\r\n");
        let program = t.to_meta(&written, id).unwrap();
        let tokens: Vec<_> = program
            .concrete()
            .unwrap()
            .nodes("children")
            .into_iter()
            .filter(|child| {
                child.str("type") == Some("comment")
                    && child.str("text").is_some_and(|s| s.contains("π 😀"))
            })
            .collect();
        assert_eq!(tokens.len(), 6, "{id}");
        let start = tokens[4].number("start").unwrap();
        let edited = universal_translator::meta::rewrite(program.to_sequence(), |mut item| {
            if item.is("Comment") && item.layout().number("start") == Some(start) {
                item.set("text", "漢字 β");
            }
            item
        });
        let output = t.from_meta(&edited, id, Some(id), Mode::default()).unwrap();
        assert_eq!(output.matches("π 😀").count(), 5, "{id}");
        let reread = t.to_meta(&output, id).unwrap();
        let body = reread.nodes("functions")[0].node("body").unwrap();
        assert_eq!(
            body.nodes("statements")[0].str("text"),
            Some("漢字 β"),
            "{id}"
        );
        assert_eq!(
            reconstruct_concrete(edited.concrete().unwrap()).unwrap(),
            written,
            "{id}"
        );
    }
}

#[test]
fn relative_layout_keeps_style_and_named_references_in_source_order() {
    use universal_translator::meta::notation::format_form;
    let source = "# π\r\nimport math\r\n\r\n# helper\r\ndef foo(a):\r\n    return a + 1\r\n\r\nprint(foo(1))\r\n";
    let program = Translator::new().to_meta(source, "python").unwrap();
    let text = format_form(&program.clone().with_layout(), false);
    assert!(text.starts_with("program\n  style\n"));
    assert!(text.contains("line-ending crlf\n    indent 4\n    final-newline true"));
    assert!(text.contains("operator-spacing spaced"));
    assert!(text.contains("  functions\n    function foo"));
    assert!(text.contains("    function main\n      body\n"));
    assert!(text.ends_with("  layout\n    comment '# π'\n    import 'import math'\n    empty line\n    comment '# helper'\n    function foo\n    empty line\n    function main\n"));
    assert_eq!(text.matches("layout\n").count(), 1);
    assert_eq!(
        reconstruct_concrete(program.concrete().unwrap()).unwrap(),
        source
    );
}

#[test]
fn relative_layout_localizes_trivia_and_keeps_script_sections_distinct() {
    use universal_translator::meta::notation::format_form;
    let translator = Translator::new();
    let show = |input: &str| {
        format_form(
            &translator
                .to_meta(input, "javascript")
                .unwrap()
                .with_layout(),
            false,
        )
    };
    let text = show("function plus(a)\n{\n\t// note\n\treturn a  + 1;\n}\nconsole.log(plus(1));\n");
    assert!(text.contains("indent tab\n    braces next-line"));
    assert!(text.contains("      layout\n        comment '// note'\n        statement 1\n        whitespace '  ' (after a) (before +)\n    function main"));
    let compact = show("const x = 1 + 2;\nconsole.log(x+3);");
    assert!(compact.contains("whitespace '' (after x) (before +)"));
    assert!(compact.contains("whitespace '' (after +) (before 3)"));
    assert!(!compact.contains("layout-reference"));
    let repeated = show("const a = 1; console.log(a + a + a  + a); console.log(a + a  + a);");
    assert!(repeated.contains("whitespace '  ' (after a) (before +) (occurrence 3)"));
    assert!(repeated.contains("whitespace '  ' (after a) (before +) (occurrence 2)"));
    assert_eq!(repeated.matches("whitespace ").count(), 2);
    let split = show("const x = 1;\nfunction plus(a) { return a + 1; }\nconsole.log(plus(x));\n");
    assert!(split.contains("part 1\n        statement 1\n        part 2\n        statement 2"));
    assert!(
        split.contains("function main (part 1)\n    function plus\n    function main (part 2)")
    );
    let named = show("function main() { console.log(1); }\nmain();\n");
    assert!(named.contains("  layout\n    function main\n    function main (entry true)"));
}

#[test]
fn relative_layout_places_comments_in_their_branch_or_entry_body_once() {
    use universal_translator::meta::notation::format_form;
    let translator = Translator::new();
    for (from, input, comment) in [
        (
            "javascript",
            "function inc(a) {\n  if (a > 0) {\n    // condition\n    return a + 1;\n  }\n  return a;\n}\nconsole.log(inc(3));",
            "// condition",
        ),
        (
            "python",
            "def inc(a):\n    if a > 0:\n        # condition\n        return a + 1\n    return a\nprint(inc(3))",
            "# condition",
        ),
        (
            "c",
            "#include <stdio.h>\nint main() {\n    // inside\n    printf(\"%d\\n\", 1);\n    return 0;\n}\n",
            "// inside",
        ),
    ] {
        let program = translator.to_meta(input, from).unwrap().with_layout();
        let text = format_form(&program, false);
        assert_eq!(text.matches("comment ").count(), 1, "{text}");
        let (functions, _) = text.rsplit_once("\n  layout\n").unwrap();
        assert!(
            functions.contains(&format!("comment '{comment}'")),
            "{text}"
        );
        assert!(functions.contains("statement 1"), "{text}");
        assert_eq!(
            reconstruct_concrete(program.concrete().unwrap()).unwrap(),
            input
        );
    }
}
