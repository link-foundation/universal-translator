//! Issue #14: identifier languages. The names a program declares are
//! translated to another natural language, through the meta program or, when
//! the programming language stays, in place. The JavaScript twin is
//! js/tests/identifiers.test.js.

use std::collections::HashMap;
use std::io::Write;
use std::process::{Command, Stdio};

use universal_translator::formal::names::{ascii_name, name_words};
use universal_translator::{Options, Translator};

const SOURCE: &str = "// Sum of squares
function sumOfSquares(numbers) {
  let total = 0;
  for (let index = 0; index < numbers.length; index++) {
    total += numbers[index] * numbers[index];
  }
  return total;
}
console.log(sumOfSquares([1, 2, 3]));
";

/// A fixed dictionary, so the tests do not depend on the vocabulary.
fn stub() -> Translator {
    let words: HashMap<&str, &str> = [
        ("sum", "сумма"),
        ("of", ""),
        ("squares", "квадратов"),
        ("numbers", "числа"),
        ("total", "итог"),
        ("index", "индекс"),
    ]
    .into_iter()
    .collect();
    Translator::new().with_comment_translator(move |text, _, _| {
        Ok(text
            .split(' ')
            .map(|word| {
                words
                    .get(word.to_lowercase().as_str())
                    .map_or(word.to_owned(), |known| (*known).to_owned())
            })
            .collect::<Vec<_>>()
            .join(" "))
    })
}

fn russian() -> Options {
    Options::default()
        .with_identifier_language("russian", None)
        .expect("an identifier language")
}

fn translated(translator: &Translator, source: &str, to: &str, options: Options) -> String {
    translator
        .translate_with(source, "javascript", to, options)
        .expect("a translation")
}

#[test]
fn renames_the_declared_names_in_place_keeping_every_other_character() {
    let expected = SOURCE
        .replace("sumOfSquares", "суммаКвадратов")
        .replace("numbers", "числа")
        .replace("total", "итог")
        .replace("index", "индекс");
    let output = translated(&stub(), SOURCE, "javascript", russian());
    assert_eq!(output, expected);
    assert!(output.contains("console.log(суммаКвадратов"));
    assert!(output.contains(".length"));
}

#[test]
fn spells_translated_names_in_the_convention_of_the_target() {
    let output = translated(&stub(), SOURCE, "python", russian());
    assert!(output.contains("def сумма_квадратов(числа):"), "{output}");
    assert!(
        output.contains("print(сумма_квадратов([1, 2, 3]))"),
        "{output}"
    );
}

#[test]
fn transliterates_names_for_languages_with_ascii_names_only() {
    let output = translated(&stub(), SOURCE, "c", russian());
    assert!(output.contains("summa_kvadratov("), "{output}");
    assert!(output.contains("int itog = 0;"), "{output}");
}

#[test]
fn translates_the_comments_and_the_names_together() {
    let options = russian()
        .with_comment_language("russian", None)
        .expect("a comment language");
    let output = translated(&stub(), SOURCE, "javascript", options);
    assert_eq!(output.lines().next(), Some("// сумма  квадратов"));
    assert!(output.contains("function суммаКвадратов(числа) {"));
}

/// The names are taken in sorted order: "sum" gets the translation first.
#[test]
fn never_makes_two_names_one() {
    let translator = Translator::new().with_comment_translator(|_, _, _| Ok("итог".to_owned()));
    let twins = "let total = 1;\nlet sum = 2;\nconsole.log(total + sum);\n";
    assert_eq!(
        translated(&translator, twins, "javascript", russian()),
        "let total = 1;\nlet итог = 2;\nconsole.log(total + итог);\n"
    );
}

#[test]
fn renames_names_inside_interpolated_texts_through_the_meta_program() {
    let quoted = "let total = 1;\nconsole.log(`${total}`);\n";
    let output = translated(&stub(), quoted, "javascript", russian());
    assert!(output.contains("итог"), "{output}");
    assert!(!output.contains("total"), "{output}");
}

#[test]
fn reads_names_written_in_other_scripts() {
    let cyrillic = "let итог = 1;\nconsole.log(итог);\n";
    assert_eq!(
        translated(&Translator::new(), cyrillic, "python", Options::default()),
        "итог = 1\nprint(итог)\n"
    );
    assert_eq!(name_words("суммаКвадратов"), ["сумма", "квадратов"]);
    assert_eq!(ascii_name("größeÉtat".to_owned(), "c", false), "grosseEtat");
    assert_eq!(ascii_name("世".to_owned(), "c", false), "u4e16");
    assert_eq!(ascii_name("итог".to_owned(), "python", false), "итог");
}

#[test]
fn refuses_identifier_languages_that_do_not_exist() {
    assert!(
        Options::default()
            .with_identifier_language("klingon", None)
            .is_err()
    );
}

#[test]
fn is_an_option_of_the_command_line() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_universal-translator"))
        .args([
            "translate",
            "javascript",
            "python",
            "-",
            "--identifier-language",
            "russian",
            "--identifier-from",
            "english",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("the command line");
    child
        .stdin
        .take()
        .expect("standard input")
        .write_all(b"let total = 1;\nconsole.log(total);\n")
        .expect("the input");
    let output = child.wait_with_output().expect("the output");
    assert_eq!(output.status.code(), Some(0));
    let text = String::from_utf8(output.stdout).expect("UTF-8 output");
    assert!(!text.contains("total"), "{text}");
}

#[test]
fn escapes_php_and_perl_built_in_function_names_without_renaming_unrelated_variables() {
    use universal_translator::{Mode, check_equivalence, translate};
    let input = "function pack(n) { return n + 1; }\n\
                 function pack_(n) { return n + 2; }\n\
                 const shuffle = 4;\n\
                 console.log(pack(shuffle) + pack_(5));";
    for to in ["php", "php@5", "perl"] {
        let output = translate(input, "javascript", to, Mode::default()).unwrap();
        assert!(output.contains(if to == "perl" {
            "sub pack_ "
        } else {
            "function pack_("
        }));
        assert!(output.contains(if to == "perl" {
            "sub pack__ "
        } else {
            "function pack__("
        }));
        assert!(output.contains("pack_($shuffle)"));
        let check = check_equivalence(
            &Translator::new(),
            (input, "javascript"),
            (Some(&output), to),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{:?}", check.differences);
    }
}

#[test]
fn variable_sigils_distinguish_php_and_perl_names_from_keywords() {
    use universal_translator::{Mode, translate};
    for (language, source, variable) in [
        (
            "perl",
            "my $last = 1;\nwhile ($last < 3) { $last = $last + 1; last; }\nprint $last, \"\\n\";\n",
            "last",
        ),
        (
            "php",
            "<?php\n$echo = 1;\nwhile ($echo < 3) { $echo = $echo + 1; break; }\necho $echo, \"\\n\";\n",
            "echo",
        ),
    ] {
        let result = translate(source, language, "javascript", Mode::default()).unwrap();
        assert!(result.contains(&format!("{variable} += 1;")), "{result}");
        assert!(result.contains("break;"));
        assert!(result.contains(&format!("console.log({variable});")));
    }
    let result = translate(
        "<?php\n$true = 12;\necho $true, \"\\n\";\n",
        "php",
        "javascript",
        Mode::default(),
    )
    .unwrap();
    assert!(result.contains("console.log(true_);"), "{result}");
}

#[test]
fn separates_case_symbols_and_literal_escape_names() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    let source = "let dog = 1; let Dog = 2; let DOG = 4; let Δ = 8; let δ = 16; let utid_394 = 32; let dogCount = 64; let dogcount = 128; console.log(dog + Dog + DOG + Δ + δ + utid_394); console.log(dogCount + dogcount);";
    for to in ["vb", "ada", "pascal", "fortran", "python@2", "zig", "sql"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "javascript"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{to}: {:?}", report.differences);
        let sum = if to == "sql" {
            "utid_394) + v_utid_3b4"
        } else {
            "utid_394 + utid_3b4"
        };
        assert!(report.translation.contains(sum));
        assert!(!report.translation.contains(['Δ', 'δ']));
        let changed = report.translation.replace(sum, &sum.replace("3b4", "394"));
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn separates_case_sensitive_sqlite_temporary_tables() {
    let source = r#"const dog = "a"; const Dog = "b"; console.log(`${dog}${Dog}`);"#;
    let report = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    for table in ["v_utid_64_6f_67", "v_utid_44_6f_67"] {
        assert!(
            report
                .translation
                .contains(&format!("CREATE TEMP TABLE {table}"))
        );
    }
}

#[test]
fn protects_case_and_underscore_insensitive_nim_spellings() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    let source = "let dog = 1; let Dog = 2; let DOG = 4; let Δ = 8; let δ = 16; let utid000394 = 32; let dogCount = 64; let dogcount = 128; console.log(dog + Dog + DOG + Δ + δ + utid000394); console.log(dogCount + dogcount);";
    let check = |translation: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (translation, "nim"),
            Options::default(),
        )
        .unwrap()
    };
    let report = check(None);
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(report.translation.contains("utid_000394 + utid_0003b4"));
    assert!(!report.translation.contains("let utid000394 ="));
    let changed = report.translation.replace("utid_0003b4 +", "utid_000394 +");
    assert!(!check(Some(&changed)).equivalent);
}

#[test]
fn distinguishes_scalar_bindings_in_ascii_dart_identifiers() {
    use universal_translator::check_equivalence;
    let source = "let Δ = 1; let δ = 7; let D = 3; let d = 2; console.log(Δ + δ + D + d);";
    let translator = Translator::new();
    let check = |translation: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (translation, "dart"),
            Options::default(),
        )
        .unwrap()
    };
    let report = check(None);
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(report.translation.contains("utid_394 + utid_3b4 + D + d"));
    let changed = report.translation.replace("utid_3b4 +", "utid_394 +");
    assert!(!check(Some(&changed)).equivalent);
}

#[test]
fn distinguishes_case_sensitive_declarations() {
    use universal_translator::{Mode, check_equivalence};
    let translator = Translator::new();
    let source = "let Δ = 1; let δ = 7; Δ++; console.log(Δ); console.log(δ);";
    for to in [
        "python",
        "go",
        "rust",
        "javascript",
        "c",
        "cpp",
        "java",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "d",
        "swift",
        "csharp",
        "ruby",
    ] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "javascript"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        assert_eq!(report.translation.matches('Δ').count(), 3);
        assert_eq!(report.translation.matches('δ').count(), 2);
        let mut changed = report.translation;
        let offset = changed.rfind('δ').unwrap();
        changed.replace_range(offset..offset + 'δ'.len_utf8(), "Δ");
        assert!(!check(Some(&changed)).equivalent);
    }
    let input =
        "function pets(){let dog=1;let Dog=2;let DOG=3;return dog+Dog+DOG;} console.log(pets());";
    let result = check_equivalence(
        &translator,
        (input, "javascript"),
        (None, "ruby"),
        Options::default(),
    )
    .unwrap();
    assert!(result.translation.contains("return dog + _Dog + _DOG"));
    assert!(result.equivalent);
    for (source, from, to, fragment) in [
        (
            "Δ = 1\nΔ += 1\nprint(Δ)\n",
            "python",
            "javascript",
            "console.log(Δ);",
        ),
        (
            "let dog = 1; let Dog = 2; let DOG = 3; let dogCount = dog + Dog + DOG; console.log(dogCount);",
            "javascript",
            "python",
            "dog_count = dog + Dog + DOG",
        ),
        (
            "let dogCount = 1; let dog_count = 2; console.log(dogCount + dog_count);",
            "javascript",
            "python",
            "print(dogCount + dog_count)",
        ),
    ] {
        let output = translator
            .translate(source, from, to, Mode::default())
            .unwrap();
        assert!(output.contains(fragment), "{output}");
    }
}

#[test]
fn separates_range_bindings_from_counting_ranges() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    for to in ["python", "go"] {
        for local in ["n", "range_"] {
            let input = format!(
                "function total({local}) {{ let range = 0; for (let k = 1; k < {local}; k++) {{ range += k; }} return range; }} console.log(total(5));"
            );
            let result = check_equivalence(
                &translator,
                (&input, "javascript"),
                (None, to),
                Options::default(),
            )
            .unwrap();
            assert!(result.equivalent, "{:?}", result.differences);
            let output = result.translation;
            assert!(output.contains("range_ += k"), "{output}");
            if local == "range_" {
                assert!(output.contains("range__"), "{output}");
            }
            if to == "python" {
                assert!(output.contains("for k in range(1, "), "{output}");
            }
        }
    }
}

#[test]
fn avoids_lean_syntax_keywords_in_function_names_and_parameters() {
    let source = "function matches(prefix) { return prefix + 1; } console.log(matches(2));";
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "lean"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let output = result.translation;
    assert!(output.contains("def matches_ (prefix_ : Int)"), "{output}");
    assert!(output.contains("IO.println (matches_ 2)"), "{output}");
}

#[test]
fn separates_rust_reserved_keywords_from_suffixed_names() {
    let source =
        "function gen(box, box_) { let priv = box + box_; return priv; } console.log(gen(3, 5));";
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "rust"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let output = result.translation;
    assert!(
        output.contains("fn gen_(box_: i64, box__: i64)"),
        "{output}"
    );
    assert!(output.contains("return priv_;"), "{output}");
}

#[test]
fn avoids_strict_mode_arguments_and_eval_bindings_in_ecmascript() {
    let source = "arguments = 1\neval = 2\narguments_ = 3\nprint(arguments + eval + arguments_)";
    for target in ["javascript", "javascript@es5", "typescript"] {
        let result = universal_translator::check_equivalence(
            &Translator::new(),
            (source, "python"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let output = result.translation;
        assert!(output.contains("arguments_ = 1"), "{output}");
        assert!(output.contains("eval_ = 2"), "{output}");
        assert!(output.contains("arguments__ = 3"), "{output}");
    }
}

#[test]
fn separates_go_slice_builtins_from_bindings_and_suffixes() {
    let source = "function size(len, len_, make) { const cells = new Array(make).fill(0); return cells.length + len + len_; } console.log(size(1, 2, 3));";
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "go"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let output = result.translation;
    assert!(output.contains("make([]int, make_)"), "{output}");
    assert!(output.contains("len(cells) + len_ + len__"), "{output}");
}

#[test]
fn keeps_import_words_used_as_local_variables() {
    for (from, source) in [
        (
            "go",
            "package main\nimport \"fmt\"\nfunc main(){\nuse := 1\nuse++\nfmt.Println(use)\n}\n",
        ),
        ("python", "using = 1\nusing += 1\nprint(using)\n"),
        (
            "javascript",
            "let require = [1]; require[0] = 2; console.log(require[0]);",
        ),
    ] {
        let result = universal_translator::check_equivalence(
            &Translator::new(),
            (source, from),
            (None, "rust"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(
            result.translation.contains("println!"),
            "{}",
            result.translation
        );
    }
}

#[test]
fn separates_pascal_array_primitives_from_bindings() {
    let source = "const values = [1, 2]; const length = values.length; console.log(length);";
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "pascal"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("Length_ := Length(Values)"));
}

#[test]
fn resolves_pascal_length_from_open_array_parameters_without_a_subscript() {
    let source =
        "function delta(a,b) { return a.length - b.length; } console.log(delta([1,2],[4]));";
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "pascal"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("Length(A) - Length(B)"));
}

#[test]
fn separates_escaped_names_from_scala_type_annotations() {
    let translator = Translator::new();
    let source = "function test(match) { let yieldCount = match; let type = 0; type += yieldCount; return type; } console.log(test(1));";
    for to in ["scala", "scala@2.9"] {
        let report = universal_translator::check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.translation.contains("match_ : Long"));
        assert!(report.translation.contains("var type_ : Long"));
        assert!(report.equivalent, "{:?}", report.differences);
    }
}

#[test]
fn avoids_shadowing_fortran_intrinsics() {
    use universal_translator::check_equivalence;
    for name in ["sign", "rank", "Rank"] {
        let input = format!("function {name}(n) {{ return n; }} console.log({name}(1));");
        let report = check_equivalence(
            &Translator::new(),
            (input.as_str(), "javascript"),
            (None, "fortran"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent);
        let name = name.to_ascii_lowercase();
        let translation = report.translation.to_ascii_lowercase();
        assert!(translation.contains(&format!("function {name}_(")));
        assert!(translation.contains(&format!("{name}_(1_8)")));
    }
}

#[test]
fn preserves_distinct_unicode_variables_in_ascii_rattle_source() {
    let result = universal_translator::check_equivalence(
        &Translator::new(),
        ("let Δ = 1; let δ = 2; console.log(Δ + δ);", "javascript"),
        (None, "rattle"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("utid_394 + utid_3b4"));
}

#[test]
fn keeps_user_functions_distinct_from_gamemaker_builtins() {
    for name in ["mean", "power"] {
        let source =
            format!("function {name}(value) {{ return value + 1; }} console.log({name}(7));");
        let result = universal_translator::check_equivalence(
            &Translator::new(),
            (source.as_str(), "javascript"),
            (None, "gml"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let output = result.translation;
        assert!(
            output.contains(&format!("function {name}_(value)")),
            "{output}"
        );
        assert!(
            output.contains(&format!("show_debug_message({name}_(7));")),
            "{output}"
        );
    }
}
