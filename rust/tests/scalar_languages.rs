use universal_translator::formal::{
    languages::{SCALAR_LANGUAGE_IDS, language_syntax},
    parser::parse_program,
};
use universal_translator::meta::same_meaning;
use universal_translator::translator::languages;
use universal_translator::{Mode, Translator, reconstruct_concrete};

#[test]
fn scalar_sources_keep_their_concrete_syntax_and_meaning() {
    let t = Translator::new();
    let expected = t
        .to_meta(
            "function add(a, b) { return a + b; }\nconsole.log(add(13, 9));\n",
            "javascript",
        )
        .unwrap();
    let roots =
        links_notation::parse_lino_to_links(include_str!("../../examples/scalar/functions.lino"))
            .unwrap();
    let [
        links_notation::LiNo::Link {
            id: Some(name),
            values,
        },
    ] = roots.as_slice()
    else {
        panic!("Expected a functions document");
    };
    assert_eq!(name, "functions");
    let sources = values
        .iter()
        .map(|sample| {
            let links_notation::LiNo::Link {
                id: Some(language),
                values: lines,
            } = sample
            else {
                panic!("Expected a named example");
            };
            let mut source = String::new();
            for line in lines {
                let links_notation::LiNo::Ref(text) = line else {
                    panic!("Expected one line")
                };
                if text != "blank-line" {
                    source.push_str(text);
                }
                source.push('\n');
            }
            (language.as_str(), source)
        })
        .collect::<std::collections::BTreeMap<_, _>>();
    assert_eq!(sources.len(), SCALAR_LANGUAGE_IDS.len());
    assert_eq!(
        languages()
            .iter()
            .filter(|l| l.scalar)
            .map(|l| l.id)
            .collect::<Vec<_>>(),
        SCALAR_LANGUAGE_IDS
    );
    for id in SCALAR_LANGUAGE_IDS {
        let source = &sources[id];
        let tree = parse_program(source, &language_syntax(id).unwrap()).unwrap();
        assert_eq!(
            reconstruct_concrete(tree.node("syntax").unwrap()).unwrap(),
            source.as_str()
        );
        let meta = t.to_meta(source, id).unwrap();
        assert!(same_meaning(&expected, &meta), "{id}: {meta:?}");
    }
}

#[test]
fn scalar_values_and_nested_calls_round_trip() {
    let t = Translator::new();
    for text in [
        "print(\"שלום\")\n",
        "print(True)\n",
        "def square(n):\n    return n * n\n\nvalue = 3\nprint(square(square(value)))\n",
    ] {
        let meta = t.to_meta(text, "python").unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = t
                .from_meta(&meta, id, Some("python"), Mode::ContextDependent)
                .unwrap();
            let back = t.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
}

#[test]
fn scalar_dialects_preserve_script_main_and_literal_interpolation_markers() {
    let t = Translator::new();
    for source in [
        "def main(x):\n    return x + 2\n\nprint(main(4))\n",
        "print(\"literal #{value} ${value}\")\n",
    ] {
        let meta = t.to_meta(source, "python").unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = t
                .from_meta(&meta, id, Some("python"), Mode::default())
                .unwrap();
            let back = t.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
    for id in ["ruby", "crystal"] {
        let meta = t
            .to_meta("def main(n)\n  n + 1\nend\nputs main(2)\n", id)
            .unwrap();
        let result = t
            .from_meta(&meta, "python", Some(id), Mode::default())
            .unwrap();
        assert!(result.contains("return n + 1"), "{id}: {result}");
    }
}

#[test]
fn scalar_control_flow_preserves_bounds_transfers_and_quoted_operands() {
    let t = Translator::new();
    let branch =
        "function sign(x) { if (x < 0) { return 0; } else { return 1; } } console.log(sign(2));";
    let flow = "let next = 0; for (let i = 1; i < 7; i++) { if (i === 3) { continue; } next = next + i; } while (next > 0) { if (next === 2) { break; } next = next - 1; } console.log(next);";
    let call = r#"function echo(text) { return text; } console.log(echo("שלום"));"#;
    for id in ["blood", "crystal", "elixir", "kova", "rattle"] {
        for source in [branch, flow, call] {
            let meta = t.to_meta(source, "javascript").unwrap();
            let code = t
                .from_meta(&meta, id, Some("javascript"), Mode::default())
                .unwrap();
            let back = t
                .to_meta(&code, id)
                .unwrap_or_else(|err| panic!("{id}: {code}\n{err}"));
            assert!(same_meaning(&meta, &back), "{id}: {code}");
            if id == "crystal" && source == flow {
                assert!(code.contains("(1...7).each do |i|") && code.contains("next_ ="));
            }
            if id == "kova" && source == flow {
                assert!(code.contains("for i in i64(1)..<7") && code.contains("for next > 0"));
            }
            if id == "elixir" && source == branch {
                assert!(code.contains("if x < 0 do"));
            }
        }
    }
}

#[test]
fn all_registered_readers_writers_and_editions_preserve_the_portable_contract() {
    use universal_translator::translator::natural_languages;
    use universal_translator::{Options, check_equivalence};
    let t = Translator::new();
    let mut profiles = std::collections::BTreeSet::new();
    for language in languages() {
        assert!(profiles.insert(language.id.to_owned()));
        for v in language.versions {
            assert!(profiles.insert(format!("{}@{}", language.id, v.version)));
        }
    }
    for language in natural_languages() {
        assert!(profiles.insert(language.id.to_owned()));
    }
    let programs: std::collections::BTreeMap<String, String> =
        serde_json::from_str(include_str!("../../data/conformance/portable.json")).unwrap();
    assert!(!programs.is_empty() && !profiles.is_empty());
    for (feature, source) in programs {
        for to in &profiles {
            let result =
                check_equivalence(&t, (&source, "javascript"), (None, to), Options::default())
                    .unwrap_or_else(|err| panic!("{feature} → {to}: {err}"));
            assert!(!result.translation.trim().is_empty(), "{to}");
            assert!(
                result.equivalent,
                "{feature} → {to}: {:?}",
                result.differences
            );
        }
    }
}

#[test]
fn elixir_passes_rebound_state_through_nested_reductions() {
    let translator = Translator::new();
    for source in [
        "let x = 7; while (x > 0) { if (x % 2 === 1) { x = x - 1; } x = Math.trunc(x / 2); } console.log(x);",
        "let a=3; let b=1; while(a>0){ while(b<3){ b = b + 1; } if(a>1){ b = b + a; } else { b = b - a; } a = a - 1; } console.log(b);",
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let code = translator
            .from_meta(&meta, "elixir", Some("javascript"), Mode::default())
            .unwrap();
        let back = translator.to_meta(&code, "elixir").unwrap();
        assert!(same_meaning(&meta, &back), "{code}");
        assert!(
            translator
                .to_meta(&code.replace("{:halt,", "{:cont,"), "elixir")
                .is_err()
        );
    }
}

#[test]
fn agda_nested_actions_preserve_dynamic_remainders_and_reject_literal_zero() {
    let t = Translator::new();
    let source = "for (let n=1; n<9; n++) { if (n % 2 === 0) { console.log(n); } else if (n < 5) { console.log(1); } else { console.log(2); } }";
    let meta = t.to_meta(source, "javascript").unwrap();
    let code = t
        .from_meta(&meta, "agda", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("Data.Nat.DivMod"));
    assert!(same_meaning(&meta, &t.to_meta(&code, "agda").unwrap()));
    let dynamic = t
        .to_meta("let n = 2; console.log(13 % n);", "javascript")
        .unwrap();
    let agda = t
        .from_meta(&dynamic, "agda", Some("javascript"), Mode::default())
        .unwrap();
    assert!(agda.contains("remainderI (integer (pos 13)) (fetch v-n)"));
    assert!(same_meaning(&dynamic, &t.to_meta(&agda, "agda").unwrap()));
    let zero = t
        .to_meta("let n = 2; console.log(13 % 0);", "javascript")
        .unwrap();
    assert!(
        t.from_meta(&zero, "agda", Some("javascript"), Mode::default())
            .is_err()
    );
}

#[test]
fn agda_io_applications_preserve_programs_and_runtime_operands() {
    let t = Translator::new();
    let samples: std::collections::BTreeMap<String, String> =
        serde_json::from_str(include_str!("fixtures/agda-actions.json")).unwrap();
    for (file, body) in samples {
        let source = std::fs::read_to_string(format!(
            "{}/examples/programs/{file}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap();
        let language = if file.ends_with(".py") {
            "python"
        } else {
            "javascript"
        };
        let checked = universal_translator::check_equivalence(
            &t,
            (&source, language),
            (None, "agda"),
            universal_translator::Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{file}: {:?}", checked.differences);
        assert!(checked.translation.ends_with(&body), "{file}");
    }
}

#[test]
fn agda_returns_and_flat_action_tails_follow_the_reader_limits() {
    let t = Translator::new();
    let actions = |n| {
        format!(
            "let i = 0;\n{}while (i < 113) {{ i = i + 1; }} console.log(i);",
            "i = i + 1;\n".repeat(n)
        )
    };
    for source in [
        "function f(x) { if (x < 1) { return 0; } else { return 1; } } console.log(f(2));"
            .to_owned(),
        actions(112),
    ] {
        let meta = t.to_meta(&source, "javascript").unwrap();
        let code = t
            .from_meta(&meta, "agda", Some("javascript"), Mode::default())
            .unwrap();
        assert!(same_meaning(&meta, &t.to_meta(&code, "agda").unwrap()));
        let nested = code.replace("(execute ", &format!("(execute {}", "(next ".repeat(170)));
        assert!(t.to_meta(&nested, "agda").is_err());
    }
    let large = t.to_meta(&actions(170), "javascript").unwrap();
    assert!(
        t.from_meta(&large, "agda", Some("javascript"), Mode::default())
            .is_err()
    );
}

#[test]
fn agda_distinguishes_scalars_and_encoded_bytes() {
    let t = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/832.json")).unwrap();
    let meta = t
        .to_meta(task["source"].as_str().unwrap(), "javascript")
        .unwrap();
    let code = t
        .from_meta(&meta, "agda", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("(scalarCount (fetch v-text))"));
    assert!(code.contains("(byteCount (fetch v-text))"));
    assert!(same_meaning(&meta, &t.to_meta(&code, "agda").unwrap()));
}

#[test]
fn scalar_programs_preserve_effects() {
    let translator = Translator::new();
    for source in [
        include_str!("../../examples/programs/library/copy-file-bytes.js"),
        "console.error(\"Goodbye, World!\");\n",
    ] {
        let program = translator.to_meta(source, "javascript").unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = translator
                .from_meta(&program, id, Some("javascript"), Mode::default())
                .unwrap();
            let back = translator.to_meta(&code, id).unwrap();
            assert!(same_meaning(&program, &back), "{id}: {code}");
        }
    }
}

#[test]
fn scalar_random_draws_round_trip_with_loop_transfers_and_array_reads() {
    let t = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/2206.json"),
        include_str!("../../examples/rosetta/22873.json"),
    ] {
        let value: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let meta = t
            .to_meta(value["source"].as_str().unwrap(), "javascript")
            .unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = t
                .from_meta(&meta, id, Some("javascript"), Mode::default())
                .unwrap();
            let back = t
                .to_meta(&code, id)
                .unwrap_or_else(|err| panic!("{id}: {err}"));
            assert!(same_meaning(&meta, &back), "{id}");
        }
    }
}

#[test]
fn elixir_else_if_preserves_the_conditional_tree() {
    let t = Translator::new();
    let source = "let x = 1; if (x > 3) { x = 0; } else if (x > 0) { x = 8; } else { x = 2; } console.log(x);";
    let meta = t.to_meta(source, "javascript").unwrap();
    let code = t
        .from_meta(&meta, "elixir", Some("javascript"), Mode::default())
        .unwrap();
    assert!(same_meaning(&meta, &t.to_meta(&code, "elixir").unwrap()));
}

#[test]
fn agda_preserves_c_arguments_and_exit_status() {
    let t = Translator::new();
    let source = include_str!("../../examples/programs/library/c-command-line.c");
    let checked = universal_translator::check_equivalence(
        &t,
        (source, "c"),
        (None, "agda"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    let code = checked.translation;
    assert!(code.contains("main = (executeStatus (local Texts (programArguments)"));
    assert!(code.contains("(yield (integer (pos 7)))"));
    assert!(
        t.to_meta(&code.replace("(programArguments)", "(arguments)"), "agda")
            .is_err()
    );
}

#[test]
fn agda_reads_long_arrays_in_order_and_requires_the_joining_helper() {
    let t = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/20632.json")).unwrap();
    let checked = universal_translator::check_equivalence(
        &t,
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "agda"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert!(checked.translation.contains("(joinChunks (joinChunks "));
    let missing = checked.translation.replace("appendChunk [] ys = ys", "");
    assert!(t.to_meta(&missing, "agda").is_err());
}

#[test]
fn agda_integer_array_growth_requires_its_helper() {
    let t = Translator::new();
    for (source, language) in [
        (
            include_str!("../../examples/programs/collections/array-growth.js"),
            "javascript",
        ),
        (
            include_str!("../../examples/programs/collections/empty-array-growth.rs"),
            "rust",
        ),
    ] {
        let checked = universal_translator::check_equivalence(
            &t,
            (source, language),
            (None, "agda"),
            universal_translator::Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent);
        let code = checked.translation;
        assert!(code.contains("(appendInt v-values (integer (pos 3)))"));
        let missing = code.replace("snocInt [] v = v ∷ []", "");
        assert!(t.to_meta(&missing, "agda").is_err());
    }
}

#[test]
fn agda_typed_append_and_small_reals_preserve_both_helpers() {
    let t = Translator::new();
    let source = r#"const names = ["appendInt"];
names.push("blue");
const measures = [2.0];
measures.push(-0.0000000125);
const ids = [1];
ids.push(2);
console.log(names[1]);
console.log(measures[1]);
console.log(ids[1]);"#;
    let checked = universal_translator::check_equivalence(
        &t,
        (source, "javascript"),
        (None, "agda"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    let code = checked.translation;
    assert!(code.contains(r#"(appendItem v-names (string "blue"))"#));
    assert!(code.contains("0.0000000125"));
    assert!(code.contains("(appendInt v-ids"));
    for signature in ["snocItem [] v = v ∷ []", "snocInt [] v = v ∷ []"] {
        assert!(t.to_meta(&code.replace(signature, ""), "agda").is_err());
    }
}

#[test]
fn agda_negated_map_membership_preserves_the_lookup_key() {
    let t = Translator::new();
    let source = include_str!("../../examples/programs/collections/empty-collections.js");
    let checked = universal_translator::check_equivalence(
        &t,
        (source, "javascript"),
        (None, "agda"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert!(
        checked
            .translation
            .contains(r#"(notB (mapHas (fetch v-colors) (string "blue")))"#)
    );
}

#[test]
fn agda_preserves_decimal_output_for_small_fractions() {
    let t = Translator::new();
    let code = t
        .translate(
            "console.log(0.0625);",
            "javascript",
            "agda",
            Mode::default(),
        )
        .unwrap();
    assert!(code.contains("Numeric.showFFloat Nothing"));
    assert!(code.contains("Numeric.showEFloat Nothing"));
    assert!(t.to_meta(&code, "agda").is_ok());
    assert!(t.to_meta(&code.replace("1e-6", "1e-3"), "agda").is_err());
}

#[test]
fn agda_preserves_lowered_arithmetic_and_standard_io() {
    let t = Translator::new();
    let programs: std::collections::BTreeMap<String, String> =
        serde_json::from_str(include_str!("fixtures/agda-programs.json")).unwrap();
    for (file, language) in programs {
        let source = std::fs::read_to_string(format!(
            "{}/examples/programs/{file}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap();
        let checked = universal_translator::check_equivalence(
            &t,
            (&source, &language),
            (None, "agda"),
            universal_translator::Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{file}: {:?}", checked.differences);
        if file.contains("-stream") {
            assert!(checked.translation.contains("(readByte)"));
            assert!(checked.translation.contains("(writeByte "));
            let changed = checked.translation.replace("then -1 else", "then 0 else");
            assert!(t.to_meta(&changed, "agda").is_err());
        }
        if matches!(language.as_str(), "ruby" | "perl" | "python") {
            assert!(checked.translation.contains("(notEqualB (lessI "));
        }
    }
}

#[test]
fn agda_selection_keeps_the_input_field_and_evaluation_mode() {
    let t = Translator::new();
    for (source, language, operation, key) in [
        ("SELECT title FROM books;", "sql", "project", "title"),
        (
            "from entry in books select entry.Title;",
            "csharp",
            "defer",
            "Title",
        ),
    ] {
        let checked = universal_translator::check_equivalence(
            &t,
            (source, language),
            (None, "agda"),
            universal_translator::Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent);
        let code = checked.translation;
        assert!(code.contains(&format!("select v-books = {operation} (λ")));
        let changed = code.replace(key, "author");
        let check = universal_translator::check_equivalence(
            &t,
            (source, language),
            (Some(&changed), "agda"),
            universal_translator::Options::default(),
        )
        .unwrap();
        assert!(!check.equivalent);
        assert!(
            t.to_meta(&code.replace(") v-books", ") v-films"), "agda")
                .is_err()
        );
    }
    let meta = t
        .to_meta("SELECT title FROM books WHERE age > 8;", "sql")
        .unwrap();
    assert!(
        t.from_meta(&meta, "agda", Some("sql"), Mode::default())
            .is_err()
    );
}

#[test]
fn rocq_round_trips_list_growth_and_host_actions() {
    let t = Translator::new();
    for (source, language, expression, change) in [
        (
            include_str!("../../examples/programs/collections/array-growth.js"),
            "javascript",
            "List.app values [3]",
            "List.app values [8]",
        ),
        (
            include_str!("../../examples/programs/collections/empty-array-growth.rs"),
            "rust",
            "List.app values [3]",
            "List.app values [8]",
        ),
        (
            include_str!("../../examples/programs/library/c-command-line.c"),
            "c",
            "HostIO.exit_status 7",
            "HostIO.exit_status 3",
        ),
        (
            include_str!("../../examples/programs/library/c-stdio-stream.c"),
            "c",
            "HostIO.write_byte byte",
            "HostIO.write_byte 0",
        ),
        (
            include_str!("../../examples/programs/library/cpp-stream-extraction.cpp"),
            "cpp",
            "octet =? 32",
            "octet =? 33",
        ),
        (
            "const values = []; for (let i = 0; i < 3; i++) { values.push(i); } console.log(values.length);",
            "javascript",
            "List.app values [i]",
            "List.app values [2]",
        ),
    ] {
        let check = |translation: Option<&str>| {
            universal_translator::check_equivalence(
                &t,
                (source, language),
                (translation, "rocq"),
                universal_translator::Options::default(),
            )
            .unwrap()
        };
        let checked = check(None);
        assert!(checked.equivalent);
        let changed = checked.translation.replacen(expression, change, 1);
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn rocq_nullable_lookup_defers_only_linq_traversal() {
    let t = Translator::new();
    for (language, source, key) in [
        ("sql", "SELECT title FROM books;", "title"),
        ("csharp", "from entry in books select entry.Title;", "Title"),
    ] {
        let check = |translation: Option<&str>| {
            universal_translator::check_equivalence(
                &t,
                (source, language),
                (translation, "rocq"),
                universal_translator::Options::default(),
            )
            .unwrap()
        };
        let checked = check(None);
        assert!(checked.equivalent);
        assert_eq!(
            checked.translation.contains("(_ : unit)"),
            language == "csharp"
        );
        assert!(checked.translation.contains("list (option A)"));
        let changed = checked.translation.replace(key, "author");
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn java_projection_preserves_sql_snapshot_and_deferred_linq_view() {
    let t = Translator::new();
    for target in ["java", "java@5", "java@1.4"] {
        for (source, from, key) in [
            ("SELECT title FROM books;", "sql", "title"),
            ("from entry in books select entry.Title;", "csharp", "Title"),
        ] {
            let check = |translation: Option<&str>| {
                universal_translator::check_equivalence(
                    &t,
                    (source, from),
                    (translation, target),
                    universal_translator::Options::default(),
                )
                .unwrap()
            };
            let checked = check(None);
            assert!(checked.equivalent);
            let code = checked.translation;
            assert_eq!(code.contains("return new ArrayList"), from == "sql");
            assert_eq!(code.contains("(Map) table_books"), target == "java@1.4");
            assert_eq!(code.contains("List<Object>"), target != "java@1.4");
            let changed = code.replace(key, "author");
            assert!(!check(Some(&changed)).equivalent);
            let broken = code.replace("table_books.size()", "table_films.size()");
            assert!(t.to_meta(&broken, target).is_err());
        }
        let filtered = t
            .to_meta("SELECT title FROM books WHERE age > 8;", "sql")
            .unwrap();
        assert!(
            t.from_meta(&filtered, target, Some("sql"), Mode::default())
                .is_err()
        );
    }
}

#[test]
fn c_family_projections_preserve_field_keys_and_cursor_semantics() {
    let t = Translator::new();
    for target in ["c", "cpp", "objc"] {
        for (source, from) in [
            ("SELECT title FROM books;", "sql"),
            ("from entry in books select entry.title;", "csharp"),
        ] {
            let check = |translation: Option<&str>| {
                universal_translator::check_equivalence(
                    &t,
                    (source, from),
                    (translation, target),
                    universal_translator::Options::default(),
                )
                .unwrap()
            };
            let checked = check(None);
            assert!(checked.equivalent);
            let code = checked.translation;
            assert_eq!(code.contains("int ut_next("), from == "csharp");
            assert_eq!(code.contains("size_t capacity"), from == "sql");
            let changed = code.replace("\"title\"", "\"author\"");
            assert!(!check(Some(&changed)).equivalent);
        }
    }
}

#[test]
fn nullable_projections_keep_lean_and_fortran_modes_and_lookup_keys() {
    let t = Translator::new();
    for target in ["fortran", "lean"] {
        for (source, from) in [
            ("SELECT title FROM record_books;", "sql"),
            ("from entry in books select entry.title;", "csharp"),
        ] {
            let check = |translation: Option<&str>| {
                universal_translator::check_equivalence(
                    &t,
                    (source, from),
                    (translation, target),
                    universal_translator::Options::default(),
                )
                .unwrap()
            };
            let checked = check(None);
            assert!(checked.equivalent);
            let code = checked.translation;
            let deferred = if target == "lean" {
                "Nat → Option (Option α)"
            } else {
                "logical function next("
            };
            assert_eq!(code.contains(deferred), from == "csharp");
            let changed = code.replace("title", "author");
            assert!(!check(Some(&changed)).equivalent);
        }
    }
}

#[test]
fn managed_projections_look_up_rows_at_construction_or_on_access() {
    let t = Translator::new();
    for target in ["jvm", "cil"] {
        let (call, getter) = if target == "jvm" {
            ("invokestatic Selection/lookup_", "public get(I)")
        } else {
            ("call object Selection::lookup_", "instance object 'get'")
        };
        for (source, from, key) in [
            ("SELECT title FROM books;", "sql", "title"),
            ("from entry in books select entry.Title;", "csharp", "Title"),
        ] {
            let check = |translation: Option<&str>| {
                universal_translator::check_equivalence(
                    &t,
                    (source, from),
                    (translation, target),
                    universal_translator::Options::default(),
                )
                .unwrap()
            };
            let checked = check(None);
            assert!(checked.equivalent);
            let code = checked.translation;
            assert_eq!(
                code.find(call).unwrap() > code.find(getter).unwrap(),
                from == "csharp"
            );
            let changed = code.replace(key, "author");
            assert!(!check(Some(&changed)).equivalent);
            assert!(t.to_meta(&code.replacen(call, "nop", 1), target).is_err());
        }
    }
}

#[test]
fn boolean_negation_preserves_named_operands() {
    let translator = Translator::new();
    for value in [true, false] {
        let source = format!("const enabled = {value};\nconsole.log(!enabled);\n");
        let program = translator.to_meta(&source, "javascript").unwrap();
        for target in ["ruby", "crystal", "bash", "agda", "sql"] {
            let written = translator
                .from_meta(&program, target, Some("javascript"), Mode::default())
                .unwrap();
            let actual = translator.to_meta(&written, target).unwrap();
            assert!(same_meaning(&program, &actual), "{target}");
            let statements = actual.node("main").unwrap().nodes("statements");
            let expression = statements[1].node("value").unwrap();
            assert_eq!(expression.str("type"), Some("boolean"));
            assert_eq!(
                expression.node("operand").unwrap().str("type"),
                Some("boolean")
            );
        }
    }
}

#[test]
fn rocq_extracts_real_powers_with_integer_conversions() {
    let t = Translator::new();
    let source = "const base = 9; const fraction = 2.5; console.log(base ** 0.5); console.log(fraction ** 3); console.log(fraction ** 2.5); console.log(fraction ** -2);";
    let meta = t.to_meta(source, "javascript").unwrap();
    let code = t
        .from_meta(&meta, "rocq", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("HostIO.real_power (real_of_integer base) (0.5%float)"));
    assert!(code.contains("HostIO.real_power fraction (real_of_integer 3)"));
    assert!(code.contains("Extraction \"extracted.ml\" main."));
    assert!(same_meaning(&meta, &t.to_meta(&code, "rocq").unwrap()));
    let missing = code.replace("Load common_library_io.", "");
    assert!(t.to_meta(&missing, "rocq").is_err());
}

#[test]
fn agda_fetches_on_shared_lines_keep_argument_byte_ranges_in_both_directions() {
    use universal_translator::{ByteRange, Options, TextLayout, TranslationRegion};
    let source = "function delta(x, y) {\n    return x - y;\n}\nconst alpha = 17;\nconsole.log(delta(alpha, alpha));\nconsole.log(alpha - alpha);\n";
    let translator = Translator::new();
    let options = || Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    let forward = translator
        .translate_partial(source, "javascript", "agda", options(), false)
        .unwrap();
    let back = translator
        .translate_partial(&forward.text, "agda", "javascript", options(), false)
        .unwrap();
    let identifiers = regex::Regex::new(r"\b(x|y|alpha)\b").unwrap();
    let references = |text: &str| {
        identifiers
            .find_iter(text)
            .filter(|m| {
                let line = text[..m.start()].rsplit('\n').next().unwrap();
                !line.starts_with("function") && !line.starts_with("const")
            })
            .map(|m| ByteRange {
                start: m.start(),
                end: m.end(),
            })
            .collect::<Vec<_>>()
    };
    let inputs = references(source);
    let outputs = references(&back.text);
    let fetch = regex::Regex::new(r"\(fetch (v-(?:x|y|alpha))\b").unwrap();
    let fetches = fetch.captures_iter(&forward.text).collect::<Vec<_>>();
    assert_eq!(fetches.len(), 6);
    for (i, capture) in fetches.iter().enumerate() {
        let token = capture.get(1).unwrap();
        let range = ByteRange {
            start: token.start(),
            end: token.end(),
        };
        assert!(forward.region_map.contains(&TranslationRegion {
            source: inputs[i],
            target: range
        }));
        assert!(back.region_map.contains(&TranslationRegion {
            source: range,
            target: outputs[i]
        }));
    }
}

#[test]
fn zig_quoted_identifiers_preserve_names_in_assignments_and_expressions() {
    let t = Translator::new();
    let read = |id: &str, reference: &str| {
        t.to_meta(
            &format!(
                r#"pub fn main() void {{
                    var @"{id}": i64 = 1;
                    @"{id}" = (@"{reference}" + 1);
                }}"#
            ),
            "zig",
        )
    };
    for id in ["if", "return", "while", "break", "true", "and", "Δ"] {
        let program = read(id, id).unwrap();
        let statements = program.node("main").unwrap().nodes("statements");
        assert_eq!(statements[0].str("name"), Some(id));
        assert_eq!(statements[1].str("name"), Some(id));
        let value = statements[1].node("value").unwrap();
        assert_eq!(value.node("left").unwrap().str("name"), Some(id));
    }
    let escaped = read(r"\u{394}", r"\xce\x94").unwrap();
    assert!(same_meaning(&read("Δ", "Δ").unwrap(), &escaped));
    assert!(read(r"\xff", "x").is_err());
}

#[test]
fn kova_reads_string_list_results_and_constructors() {
    let translator = Translator::new();
    let source = r#"import std
import std::stdout

fn words() List<String> {
    return List<String>.from(["a", "b"])
}
fn main(io: std::Io) !std::IoError {
    let items = words()
    let copies = List<String>.filled(usize(2), "c")
    try stdout::print("${items[usize(0)]}${copies[usize(1)]}\n", io)
}
"#;
    let meta = translator.to_meta(source, "kova").unwrap();
    let js = translator
        .from_meta(&meta, "javascript", Some("kova"), Mode::default())
        .unwrap();
    assert!(js.contains(r#"return ["a", "b"]"#));
    assert!(js.contains("items[0]"));
    assert!(js.contains("copies[1]"));
}

#[test]
fn agda_action_comments_survive_function_and_main_continuations() {
    let t = Translator::new();
    let source = r#"function plus(a) {
  // π 😀 ) = "
  const value = 5;
  // 漢字 β
  return a + value;
}
// outer
console.log(plus(2));
// end"#;
    let written = t
        .translate(source, "javascript", "agda", Mode::default())
        .unwrap();
    for input in [&written, &written.replace('\n', "\r\n")] {
        let program = t.to_meta(input, "agda").unwrap();
        let syntax = program.concrete().unwrap();
        assert_eq!(reconstruct_concrete(syntax).unwrap(), *input);
        let comments: Vec<_> = syntax
            .nodes("children")
            .into_iter()
            .filter(|t| t.str("type") == Some("comment"))
            .collect();
        assert_eq!(
            comments
                .iter()
                .map(|t| t.str("text").unwrap())
                .collect::<Vec<_>>(),
            ["-- π 😀 ) = \"", "-- 漢字 β", "-- outer", "-- end"]
        );
        let body = program.nodes("functions")[0]
            .node("body")
            .unwrap()
            .nodes("statements");
        let main = program.node("main").unwrap().nodes("statements");
        for (item, token) in [body[0], body[2], main[0], main[2]]
            .into_iter()
            .zip(comments)
        {
            assert!(item.is("Comment"));
            assert_eq!(
                item.str("text"),
                token.str("text").unwrap().strip_prefix("-- ")
            );
            assert_eq!(item.layout().number("start"), token.number("start"));
            assert_eq!(item.layout().number("end"), token.number("end"));
        }
        assert_eq!(
            t.from_meta(&program, "agda", None, Mode::default())
                .unwrap(),
            written
        );
    }
}

#[test]
fn agda_comments_belong_to_the_following_signature() {
    let t = Translator::new();
    let source = r#"// file = (

// α = ("
  // β 😀
function first(n) {
  const value = n + 1;
  return value;
}
// 第二
function second(n) {
  const value = n + 2;
  return value;
}
console.log(second(first(2)));"#;
    let written = t
        .translate(source, "javascript", "agda", Mode::default())
        .unwrap();
    for input in [&written, &written.replace('\n', "\r\n")] {
        let program = t.to_meta(input, "agda").unwrap();
        let functions = program.nodes("functions");
        assert_eq!(program.texts("comments"), ["file = ("]);
        assert_eq!(functions[0].texts("comments"), ["α = (\"", "β 😀"]);
        assert_eq!(functions[1].texts("comments"), ["第二"]);
        assert_eq!(
            reconstruct_concrete(program.concrete().unwrap()).unwrap(),
            *input
        );
        assert_eq!(
            t.from_meta(&program, "agda", None, Mode::default())
                .unwrap(),
            written
        );
    }
}

#[test]
fn multiline_agda_notes_group_physical_comment_lines() {
    let source = "/* α
 π */

/* 中文
 😃 */
function plus(a) {
/* 日本\r\n\n  🌸 */
// next
return a + 1;
}
console.log(plus(5));";
    let t = Translator::new();
    let written = t
        .translate(source, "javascript", "agda", Mode::default())
        .unwrap();
    let program = t.to_meta(&written, "agda").unwrap();
    let function = program.nodes("functions")[0];
    let body = function.node("body").unwrap();
    let statements = body.nodes("statements");
    assert_eq!(program.texts("comments"), ["α\n π"]);
    assert_eq!(function.texts("comments"), ["中文\n 😃"]);
    assert_eq!(statements[0].str("text"), Some("日本\r\n\n  🌸"));
    assert_eq!(statements[1].str("text"), Some("next"));
    let syntax = program.concrete().unwrap();
    assert_eq!(reconstruct_concrete(syntax).unwrap(), written);
    let tokens: Vec<_> = syntax
        .nodes("children")
        .into_iter()
        .filter(|child| child.str("type") == Some("comment"))
        .collect();
    assert_eq!(
        tokens
            .iter()
            .map(|child| child.str("text").unwrap())
            .collect::<Vec<_>>(),
        [
            "-- α",
            "--  π",
            "-- 中文",
            "--  😃",
            "-- 日本",
            "-- ",
            "--   🌸",
            "-- next"
        ]
    );
    for (owner, first, last) in [(&program, 0, 1), (function, 2, 3), (body, 4, 6)] {
        let layout = owner.layout();
        let reference = layout.nodes("references")[0];
        assert_eq!(reference.number("start"), tokens[first].number("start"));
        assert_eq!(reference.number("end"), tokens[last].number("end"));
    }
    assert_eq!(
        t.from_meta(&program, "agda", None, Mode::default())
            .unwrap(),
        written
    );
}

#[test]
fn agda_preserves_a_negative_literal_passed_to_a_pure_function() {
    let t = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/552.json")).unwrap();
    for (from, source) in [
        ("javascript", &task["source"]),
        ("rust", &task["sources"]["rust"]),
    ] {
        let check = |translation: Option<&str>| {
            universal_translator::check_equivalence(
                &t,
                (source.as_str().unwrap(), from),
                (translation, "agda"),
                universal_translator::Options::default(),
            )
            .unwrap()
        };
        let checked = check(None);
        assert!(checked.equivalent);
        assert!(checked.translation.contains("(integer (negsuc 2))"));
        let changed = checked.translation.replace("(negsuc 2)", "(pos 3)");
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn agda_preserves_sequential_loop_actions() {
    let t = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/10032.json"),
        include_str!("../../examples/rosetta/132.json"),
        include_str!("../../examples/rosetta/977.json"),
        include_str!("../../examples/rosetta/13560.json"),
        include_str!("../../examples/rosetta/13856.json"),
        include_str!("../../examples/rosetta/2998.json"),
        include_str!("../../examples/rosetta/5859.json"),
        include_str!("../../examples/rosetta/13943.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let rust = t
            .translate(source, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(source, "javascript"), (rust.as_str(), "rust")] {
            let checked = universal_translator::check_equivalence(
                &t,
                input,
                (None, "agda"),
                universal_translator::Options::default(),
            )
            .unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("(next (counting "));
        }
    }
}

#[test]
fn agda_preserves_single_assignment_in_counting_loop() {
    let source = "let n = 0; for (let i = 0; i < 4; i++) { n = n + i; } console.log(n);";
    let checked = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "agda"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert!(checked.translation.contains("(assign v-n "));
}

#[test]
fn kova_literal_hints_in_assignments_preserve_numeric_conversions() {
    let t = Translator::new();
    let code = t
        .translate(
            "let sign = 1; sign = 0 - 1; console.log(sign);",
            "javascript",
            "kova",
            Mode::default(),
        )
        .unwrap();
    assert!(code.contains("sign = 0 - 1"), "{code}");
    let read = |value: &str| {
        t.translate(
            &code.replace("0 - 1", &format!("{value} - 1")),
            "kova",
            "javascript",
            Mode::default(),
        )
        .unwrap()
    };
    assert!(read("i64(0)").contains("sign = 0 - 1;"));
    assert!(!read("i64(1.5)").contains("sign = 1.5 - 1;"));
    assert!(read("obj.i64(1)").contains("obj.i64(1)"));
}

#[test]
fn signed_range_indices_and_compound_initializers() {
    let t = Translator::new();
    let source =
        "let value = 0 - 1; for (let i = 0 - 2; i < 3; i++) { value += i; } console.log(value);";
    for (id, input, expected) in [
        ("blood", source, "0 - 2..3i64"),
        ("kova", source, "0 - 2..<i64(3)"),
        (
            "blood",
            "let values = [2, 3]; console.log(values[1]);",
            "values: Vec<i64> = [2, 3]",
        ),
    ] {
        let meta = t.to_meta(input, "javascript").unwrap();
        let code = t
            .from_meta(&meta, id, Some("javascript"), Mode::default())
            .unwrap();
        if input == source {
            assert!(code.contains("value: i64 = 0 - 1"), "{code}");
        }
        assert!(code.contains(expected), "{code}");
        assert!(
            same_meaning(&meta, &t.to_meta(&code, id).unwrap()),
            "{code}"
        );
    }
}

#[test]
fn scalar_native_ownership_and_entry_points() {
    let translator = Translator::new();
    for id in ["blood", "kova"] {
        for (source, expected) in [
            (
                r#"function identity(line) { return line; } console.log(identity("hi"));"#,
                "return line.clone()",
            ),
            (
                r#"function word() { return "hi"; } const original = word(); const saved = original; console.log(saved);"#,
                "saved = original.clone()",
            ),
            (
                "function replace(items) { items[0] = 5; return items[0]; } console.log(replace([2]));",
                "= initial_items.clone()",
            ),
            (
                r#"let left = "1"; let right = "0"; const saved = left; left += right; right = saved; console.log(left); console.log(right);"#,
                "= left.clone()",
            ),
            (
                r#"function swap() { let left = "1"; let right = "0"; const saved = left; left += right; right = saved; return right; } console.log(swap());"#,
                "right = saved.clone()",
            ),
            (
                "console.log(0 - 190); console.log(140 + 99 - 110);",
                if id == "blood" {
                    "0i64 - "
                } else {
                    "i64(0) - "
                },
            ),
            ("", "fn main("),
        ] {
            let meta = translator.to_meta(source, "javascript").unwrap();
            let code = translator
                .from_meta(&meta, id, Some("javascript"), Mode::default())
                .unwrap();
            assert!(code.contains(expected), "{id}: {code}");
            assert!(
                same_meaning(&meta, &translator.to_meta(&code, id).unwrap()),
                "{id}: {code}"
            );
        }
    }
}

#[test]
fn agda_empty_program_and_socket_dependencies() {
    let translator = Translator::new();
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/18433.json")).unwrap();
    for (source, from, sockets) in [
        ("", "javascript", false),
        (fixture["source"].as_str().unwrap(), "javascript", false),
        (
            include_str!("../../examples/programs/objects-and-concurrency/sockets.py"),
            "python",
            true,
        ),
    ] {
        let meta = translator.to_meta(source, from).unwrap();
        let code = translator
            .from_meta(&meta, "agda", Some(from), Mode::default())
            .unwrap();
        if source.is_empty() {
            assert!(code.contains("main : Main\nmain = run (return tt)"));
        }
        assert_eq!(code.contains("Network.Socket"), sockets);
        assert!(same_meaning(
            &meta,
            &translator.to_meta(&code, "agda").unwrap()
        ));
    }
}

#[test]
fn agda_reads_back_computed_divisors_and_grouped_output() {
    let t = Translator::new();
    for (task, before, after) in [
        (
            include_str!("../../examples/rosetta/11947.json"),
            "(divideI ",
            "(remainderI ",
        ),
        (
            include_str!("../../examples/rosetta/5187.json"),
            "(pos 2076)",
            "(pos 2077)",
        ),
    ] {
        let data: serde_json::Value = serde_json::from_str(task).unwrap();
        let check = |translation: Option<&str>| {
            universal_translator::check_equivalence(
                &t,
                (data["source"].as_str().unwrap(), "javascript"),
                (translation, "agda"),
                universal_translator::Options::default(),
            )
            .unwrap()
        };
        let checked = check(None);
        assert!(checked.equivalent);
        let changed = checked.translation.replacen(before, after, 1);
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn zig_avoids_primitive_integer_type_names() {
    let translator = Translator::new();
    let source = "for (let i1 = 0; i1 < 3; i1++) { const u17 = i1; console.log(u17); }";
    let zig = translator
        .translate(source, "javascript", "zig", Mode::default())
        .unwrap();
    assert!(zig.contains("var i1_: i64"));
    assert!(zig.contains("const u17_: i64 = i1_;"));
    assert!(same_meaning(
        &translator.to_meta(source, "javascript").unwrap(),
        &translator.to_meta(&zig, "zig").unwrap()
    ));
}

#[test]
fn kova_unicode_list_owns_each_item_and_accepts_previous_helpers() {
    let runtime: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/runtime-operations.json")).unwrap();
    let helper = runtime["javascript"]["TextCharacters"]
        .as_str()
        .unwrap()
        .replace("@NAME@", "ut_scalar_characters");
    let source = format!(
        "// Universal Translator Unicode scalar operation: ut_scalar_characters\n{helper}\nconst items = ut_scalar_characters(\"AΔ😀\");\nconsole.log(items[2]);\n"
    );
    let t = Translator::new();
    let original = t.to_meta(&source, "javascript").unwrap();
    let written = t
        .from_meta(&original, "kova", Some("javascript"), Mode::default())
        .unwrap();
    assert!(written.contains("result->push(own item)"));
    for program in [&written, &written.replace("push(own item)", "push(item)")] {
        assert!(same_meaning(
            &original,
            &t.to_meta(program, "kova").unwrap()
        ));
    }
}

#[test]
fn agda_separates_user_main_from_runner_and_escaped_symbol() {
    let translator = Translator::new();
    let source = "function main(){ console.log(2); } function utid_6d_61_69_6e(){ console.log(3); } main(); utid_6d_61_69_6e();";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let code = translator
        .from_meta(&meta, "agda", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("f-utid-6d-61-69-6e : IO"));
    assert!(same_meaning(
        &meta,
        &translator.to_meta(&code, "agda").unwrap()
    ));
}

#[test]
fn fortran_draws_preserve_offsets_and_indexed_stores_after_reusing_a_loop_name() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/6102.json"),
        include_str!("../../examples/rosetta/6114.json"),
        include_str!("../../examples/rosetta/7373.json"),
        include_str!("../../examples/rosetta/8935.json"),
        include_str!("../../examples/rosetta/9651.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        for (from, source) in [
            ("javascript", &task["source"]),
            ("rust", &task["sources"]["rust"]),
        ] {
            let input = source.as_str().unwrap();
            let output = translator
                .translate(input, from, "fortran", Mode::default())
                .unwrap();
            let expected = translator.to_meta(input, from).unwrap();
            let actual = translator.to_meta(&output, "fortran").unwrap();
            assert_eq!(
                universal_translator::translator::meaning_difference(&expected, &actual),
                None
            );
        }
    }
    for expr in [
        "0 * Math.floor(Math.random() * 2)",
        "Math.floor(Math.random() * 2) + Math.floor(Math.random() * 2)",
    ] {
        let error = translator
            .translate(
                &format!("const x = {expr};"),
                "javascript",
                "fortran",
                Mode::default(),
            )
            .unwrap_err();
        assert!(error.to_string().contains("complete value"), "{error}");
    }
}

#[test]
fn kova_move_is_an_operand_in_grouped_expressions_and_arguments() {
    let t = Translator::new();
    let source =
        "const move = 2; const delta = (move + 1) % 2; console.log(move); console.log(delta);";
    let code = t
        .translate(source, "javascript", "kova", Mode::default())
        .unwrap();
    assert!(code.contains("(move + 1)"), "{code}");
    let original = t.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(&original, &t.to_meta(&code, "kova").unwrap()));
}

#[test]
fn elixir_does_not_leak_the_comprehension_variable_into_a_sibling_scope() {
    let translator = Translator::new();
    let source = "const data = [1, 2]; for (const x of data) { console.log(x); } const x = 4; console.log(x);";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let code = translator
        .from_meta(&meta, "elixir", Some("javascript"), Mode::default())
        .unwrap();
    let back = translator.to_meta(&code, "elixir").unwrap();
    assert!(same_meaning(&meta, &back), "{code}");
}
