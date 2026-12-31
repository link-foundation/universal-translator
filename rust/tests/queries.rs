#[path = "queries/continuations.rs"]
mod continuations;
#[path = "queries/identifiers.rs"]
mod identifiers;

use universal_translator::formal::query_languages::query_language_ids;
use universal_translator::meta::{Node, same_meaning};
use universal_translator::natural::{check_description, check_text, natural_language_ids};
use universal_translator::translator::languages;
use universal_translator::{Mode, Options, Translator};

const SQL: &str = "SELECT age + 1 FROM people AS person WHERE age >= 18 AND age < 65;";

#[test]
fn clause_separators_inside_a_selector_stay_in_one_argument() {
    let translator = Translator::new();
    let mode = Mode::ContextDependent;
    let source = "print((9 + len([n for n in nums if n > 0])) // 2)\n";
    for language in natural_language_ids() {
        let text = translator
            .translate(source, "python", language, mode)
            .unwrap();
        assert_eq!(
            translator
                .translate(&text, language, "python", mode)
                .unwrap(),
            source,
            "{text}"
        );
    }
}

fn expression(source: &str, from: &str) -> Node {
    Translator::new()
        .to_meta(source, from)
        .unwrap()
        .node("main")
        .unwrap()
        .nodes("statements")[0]
        .node("expression")
        .unwrap()
        .clone()
}

#[test]
fn sqlite_preserves_an_ordered_deferred_projection() {
    let t = Translator::new();
    let source = "from person in people select person.Name;";
    let meta = t.to_meta(source, "csharp").unwrap();
    let view = t.from_meta(&meta, "sql", None, Mode::default()).unwrap();
    assert!(
        same_meaning(&meta, &t.to_meta(&view, "sql").unwrap()),
        "{view}"
    );
    for invalid in [
        view.replace("ut_deferred", "other"),
        view.replace("ORDER BY _rowid_", "ORDER BY Name"),
        view.replace("ORDER BY _rowid_", "WHERE Name IS NULL ORDER BY _rowid_"),
        view.repeat(2),
    ] {
        assert!(t.to_meta(&invalid, "sql").is_err(), "{invalid}");
    }
    for input in ["UT_DEFERRED", "ut_deferred"] {
        assert!(
            t.translate(
                &source.replace("people", input),
                "csharp",
                "sql",
                Mode::default()
            )
            .is_err()
        );
    }
}

#[test]
fn gml_maps_structs_eagerly_or_binds_an_independent_nullable_cursor() {
    let t = Translator::new();
    for (source, from, eager) in [
        ("-- Selection\nSELECT age FROM people;", "sql", true),
        ("from book in books select book.Title;", "csharp", false),
    ] {
        let meta = t.to_meta(source, from).unwrap();
        let output = t.from_meta(&meta, "gml", None, Mode::default()).unwrap();
        assert!(output.contains(if eager {
            "array_map(people,"
        } else {
            "method({ _ut_rows: books,"
        }));
        assert!(output.contains(if eager {
            r#"struct_get(row, "age")"#
        } else {
            r#"[true, struct_get(book, "Title")]"#
        }));
        let spaced = output.replace("struct_get(", "struct_get (  ");
        assert!(same_meaning(&meta, &t.to_meta(&spaced, "gml").unwrap()));
        assert!(
            t.to_meta(
                &output.replace("struct_get(", "struct_get(other_row, "),
                "gml"
            )
            .is_err()
        );
        if !eager {
            assert!(output.contains("[false, undefined]"));
            for changed in [
                output.replace("[false,", "[true,"),
                output.replace("+= 1", "+= 2"),
            ] {
                assert!(t.to_meta(&changed, "gml").is_err());
            }
        }
    }
    for source in [
        "SELECT a, b FROM items;",
        "SELECT a FROM items WHERE a IS NULL;",
        "SELECT age FROM method;",
    ] {
        assert!(t.translate(source, "sql", "gml", Mode::default()).is_err());
    }
}

#[test]
fn nullable_fields_in_eager_and_deferred_projections() {
    let t = Translator::new();
    for (from, source, eager) in [
        ("sql", "-- Selection\nSELECT age FROM people;", true),
        ("csharp", "from person in people select person.Name;", false),
    ] {
        let meta = t.to_meta(source, from).unwrap();
        for (id, materialize) in [
            ("go", "make("),
            ("rust", ".collect::<Vec<_>>()"),
            ("julia", "Base.map("),
            ("r", "lapply("),
        ] {
            let output = t.from_meta(&meta, id, None, Mode::default()).unwrap();
            assert!(
                same_meaning(&meta, &t.to_meta(&output, id).unwrap()),
                "{output}"
            );
            let field = if eager { "age" } else { "Name" };
            let key = format!("[\"{field}\"]");
            let lookup = if id == "r" { format!("[{key}]") } else { key };
            assert!(output.contains(&lookup));
            assert_eq!(output.contains(materialize), eager);
            if !eager && id == "go" {
                assert!(output.contains("return nil, false"));
                assert!(
                    t.to_meta(&output.replace("nil, false", "nil, true"), id)
                        .is_err()
                );
            }
            if !eager && id == "r" {
                assert!(output.contains("list(done = FALSE, value ="));
                assert!(
                    t.to_meta(&output.replace("done = FALSE", "done = TRUE"), id)
                        .is_err()
                );
            }
        }
    }
}

#[test]
fn native_collection_projections_preserve_fields_and_evaluation_strategy() {
    let t = Translator::new();
    for (from, source, eager) in [
        ("sql", "-- Selection\nSELECT age FROM people;", true),
        ("csharp", "from person in people select person.Name;", false),
        ("python", "[item for item in items]", true),
    ] {
        let meta = t.to_meta(source, from).unwrap();
        for id in ["ruby", "kotlin", "swift", "swift@1", "swift@2"] {
            let output = t.from_meta(&meta, id, None, Mode::default()).unwrap();
            assert!(output.contains(".map {"));
            assert_eq!(
                output.contains(match id {
                    "kotlin" => ".asSequence()",
                    "swift@1" => "lazy(",
                    _ => ".lazy",
                }),
                !eager
            );
            assert!(
                same_meaning(&meta, &t.to_meta(&output, id).unwrap()),
                "{output}"
            );
        }
    }
    let fields = t
        .to_meta("SELECT x, y FROM points AS point;", "sql")
        .unwrap();
    for id in ["ruby", "swift"] {
        let output = t.from_meta(&fields, id, None, Mode::default()).unwrap();
        assert!(
            same_meaning(&fields, &t.to_meta(&output, id).unwrap()),
            "{output}"
        );
    }
    assert!(
        t.from_meta(&fields, "kotlin", None, Mode::default())
            .unwrap_err()
            .message
            .contains("does not support query")
    );
}

#[test]
fn native_collection_projections_reject_conditions_computation_and_unsafe_inputs() {
    let t = Translator::new();
    for id in ["ruby", "kotlin", "swift"] {
        for (from, source) in [
            ("sql", "SELECT age FROM people WHERE age IS NULL;"),
            ("sql", "SELECT age + 1 FROM people;"),
            ("sql", r#"SELECT age FROM "class";"#),
            ("sql", r#"SELECT age FROM "two words";"#),
            ("python", "[f(x) for x in items]"),
            ("python", "[x for x in read()]"),
        ] {
            assert!(
                t.translate(source, from, id, Mode::default())
                    .unwrap_err()
                    .message
                    .contains("does not support query")
            );
        }
    }
    assert!(
        t.translate(
            "from item in lazy select item.title;",
            "csharp",
            "swift@1",
            Mode::default()
        )
        .unwrap_err()
        .message
        .contains("does not support query")
    );
}

#[test]
fn sql_negation_binds_below_comparisons_and_retains_explicit_groups() {
    let t = Translator::new();
    let q = expression("SELECT age FROM people WHERE NOT age = 18;", "sql");
    let condition = q.node("condition").unwrap();
    assert!(condition.is("SqlTruth"));
    let negation = condition.node("operand").unwrap();
    assert!(negation.is("SqlUnary"));
    assert_eq!(negation.str("operator"), Some("not"));
    assert_eq!(
        negation.node("operand").unwrap().str("operator"),
        Some("equal")
    );
    let predicates: Vec<String> =
        serde_json::from_str(include_str!("../../examples/queries/negation.json")).unwrap();
    for predicate in predicates {
        let meta = t
            .to_meta(
                &format!("SELECT age FROM people AS p WHERE {predicate};"),
                "sql",
            )
            .unwrap();
        for target in [
            "sql",
            "python",
            "javascript",
            "typescript",
            "csharp",
            "english",
            "russian",
        ] {
            let written = t
                .from_meta(&meta, target, None, Mode::ContextDependent)
                .unwrap();
            assert!(
                same_meaning(&meta, &t.to_meta(&written, target).unwrap()),
                "{target}: {predicate}: {written}"
            );
        }
    }
}

#[test]
fn query_capabilities_and_detection_are_explicit() {
    assert_eq!(query_language_ids(), ["sql"]);
    assert!(languages().iter().find(|l| l.id == "sql").unwrap().query);
    let t = Translator::new();
    assert_eq!(t.detect_language(SQL, 3)[0].id, "sql");
    assert!(
        t.translate("print(1.1)", "python", "sql", Mode::ContextDependent)
            .unwrap_err()
            .message
            .contains("selection queries")
    );
    assert!(
        t.translate_with(
            SQL,
            "sql",
            "sql",
            Options {
                common_library: true,
                ..Options::default()
            }
        )
        .unwrap_err()
        .message
        .contains("no common library")
    );
}

#[test]
fn scoped_predicates_and_projections_round_trip_four_formal_grammars() {
    let t = Translator::new();
    let meta = t.to_meta(SQL, "sql").unwrap();
    let q = expression(SQL, "sql");
    assert!(q.is("Query"));
    assert_eq!(q.str("variable"), Some("person"));
    assert!(
        q.node("projection")
            .unwrap()
            .node("left")
            .unwrap()
            .is("Index")
    );
    for language in ["sql", "python", "javascript", "typescript", "csharp"] {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let read = t.to_meta(&written, language).unwrap();
        assert!(same_meaning(&meta, &read), "{language}: {written}");
    }
}

#[test]
fn linq_comprehensions_and_filter_map_chains_keep_strategy_and_scope() {
    for (language, source) in [
        (
            "csharp",
            "(from person in people where person[\"age\"] >= 18 select person[\"age\"] + 1).ToArray();",
        ),
        (
            "python",
            "[person[\"age\"] + 1 for person in people if person[\"age\"] >= 18]",
        ),
        (
            "javascript",
            "people.filter(p => p.age >= 18).map(person => person.age + 1);",
        ),
    ] {
        let q = expression(source, language);
        assert!(q.is("Query"), "{language}: {q:?}");
        assert_eq!(q.flag("eager"), Some(true));
        assert_eq!(q.node("source").unwrap().str("name"), Some("people"));
    }
    assert_eq!(
        expression("from person in people select person.Name;", "csharp").flag("eager"),
        Some(false)
    );
    assert_eq!(
        expression("(person for person in people)", "python").flag("eager"),
        Some(false)
    );
}

#[test]
fn query_questions_and_answers_compose_through_every_natural_standard() {
    let t = Translator::new();
    let meta = t.to_meta(SQL, "sql").unwrap();
    for language in natural_language_ids() {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        assert!(written.trim_end().ends_with('?'), "{language}: {written}");
        assert_eq!(
            check_description(language).unwrap(),
            Vec::<String>::new(),
            "{language}"
        );
        let simple = t
            .translate(
                "SELECT * FROM people;",
                "sql",
                language,
                Mode::ContextDependent,
            )
            .unwrap();
        assert_eq!(
            check_text(&simple, language).unwrap(),
            Vec::<String>::new(),
            "{language}: {simple}"
        );
        let read = t
            .to_meta(&written, language)
            .unwrap_or_else(|e| panic!("{language}: {written}: {e}"));
        assert!(same_meaning(&meta, &read), "{language}: {written}");
    }
}

#[test]
fn sql_column_qualifiers_and_literal_periods_round_trip() {
    let t = Translator::new();
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/queries/identifiers.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let source = case["source"].as_str().unwrap();
        let meta = t.to_meta(source, "sql").unwrap();
        let written = t
            .from_meta(&meta, "sql", None, Mode::ContextDependent)
            .unwrap();
        let reread = t.to_meta(&written, "sql").unwrap();
        assert!(same_meaning(&meta, &reread), "{written}");
        let query = expression(source, "sql");
        assert!(query.node("projection").unwrap().is("Index"), "{source}");
    }
    let error = t
        .to_meta("SELECT missing.age FROM people;", "sql")
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Unknown SQL column qualifier missing")
    );
}

#[test]
fn ordered_projection_fields_round_trip_through_host_queries_and_prose() {
    let t = Translator::new();
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/queries/projected-rows.json")).unwrap();
    let source = fixture["source"].as_str().unwrap();
    let meta = t.to_meta(source, "sql").unwrap();
    let query = expression(source, "sql");
    let projection = query.node("projection").unwrap();
    assert!(projection.is("ArrayLiteral"));
    assert_eq!(
        projection
            .nodes("elements")
            .iter()
            .map(|value| value.kind.as_str())
            .collect::<Vec<_>>(),
        ["Index", "SqlBinary", "Index"]
    );
    for target in ["sql", "javascript", "typescript", "python", "csharp"]
        .into_iter()
        .chain(natural_language_ids())
    {
        let written = t
            .from_meta(&meta, target, None, Mode::ContextDependent)
            .unwrap();
        assert!(
            same_meaning(&meta, &t.to_meta(&written, target).unwrap()),
            "{target}: {written}"
        );
    }
    let nested = t
        .to_meta("[[row[\"age\"]] for row in people]", "python")
        .unwrap();
    let error = t
        .from_meta(&nested, "sql", None, Mode::ContextDependent)
        .unwrap_err();
    assert!(error.to_string().contains("at least two values"));
    let nested_row = t
        .to_meta("[[row, row[\"age\"]] for row in people]", "python")
        .unwrap();
    let error = t
        .from_meta(&nested_row, "sql", None, Mode::ContextDependent)
        .unwrap_err();
    assert!(error.to_string().contains("must be scalar"));
}

#[test]
fn sql_quoted_keywords_strings_and_case_are_data() {
    let t = Translator::new();
    let source = "SELECT \"from\" FROM \"MixedCase\" AS item WHERE \"where\" = 'it''s ready';";
    let meta = t.to_meta(source, "sql").unwrap();
    let written = t
        .from_meta(&meta, "sql", None, Mode::ContextDependent)
        .unwrap();
    assert!(written.contains("\"MixedCase\""), "{written}");
    assert!(written.contains("'it''s ready'"), "{written}");
    assert!(same_meaning(&meta, &t.to_meta(&written, "sql").unwrap()));
    assert!(
        expression("SELECT \"true\" FROM people;", "sql")
            .node("projection")
            .unwrap()
            .is("Index")
    );
    assert!(
        expression("SELECT NULL FROM people;", "sql")
            .node("projection")
            .unwrap()
            .is("Null")
    );
}

#[test]
fn query_results_are_collections_and_range_variables_have_local_types() {
    let t = Translator::new();
    let source = "p = 3.5\nvalues = [p + 1 for p in [1, 2]]";
    let meta = t.to_meta(source, "python").unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    assert_eq!(statements[1].str("type"), Some("array<integer>"));
    assert_eq!(
        statements[1]
            .node("value")
            .unwrap()
            .node("projection")
            .unwrap()
            .node("left")
            .unwrap()
            .str("type"),
        Some("integer")
    );
    let written = t
        .from_meta(&meta, "csharp", None, Mode::ContextDependent)
        .unwrap();
    assert!(
        written
            .contains("var values = (from pQuery2 in new[] {1, 2} select pQuery2 + 1).ToArray()"),
        "{written}"
    );
    for (expression, kind) in [
        ("[p + 1 for p in [1, 2]]", "int[]"),
        (
            "(p + 1 for p in [1, 2])",
            "System.Collections.Generic.IEnumerable<int>",
        ),
        ("[\"ready\" for p in [1, 2]]", "string[]"),
    ] {
        let written = t
            .translate(
                &format!("def values():\n    return {expression}"),
                "python",
                "csharp",
                Mode::ContextDependent,
            )
            .unwrap();
        assert!(
            written.contains(&format!("static {kind} Values()")),
            "{written}"
        );
        assert!(
            t.to_meta(&written, "csharp").unwrap().nodes("functions")[0]
                .node("body")
                .unwrap()
                .nodes("statements")[0]
                .node("value")
                .unwrap()
                .is("Query")
        );
    }
    let written = t
        .translate(
            "[[p.age for p in p.children] for p in people]",
            "python",
            "csharp",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(
        written.contains(
            "from pQuery2_ in people select (from pQuery2 in pQuery2_[\"children\"] select pQuery2[\"age\"]"
        ),
        "{written}"
    );
    let method = t
        .translate(
            "p = 1\nvalues = [p.compute() for p in people]",
            "python",
            "csharp",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(
        method.contains("from pQuery2 in people select pQuery2.compute()"),
        "{method}"
    );
    let source_collision = t
        .translate(
            "SELECT * FROM row;",
            "sql",
            "csharp",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(
        source_collision.contains("from rowQuery2 in row select rowQuery2"),
        "{source_collision}"
    );
}

#[test]
fn deferred_queries_and_unsupported_targets_are_explicit() {
    let t = Translator::new();
    let meta = t
        .to_meta("(person for person in people)", "python")
        .unwrap();
    for language in natural_language_ids()
        .into_iter()
        .chain(["python", "csharp"])
    {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        assert!(
            same_meaning(&meta, &t.to_meta(&written, language).unwrap()),
            "{language}: {written}"
        );
    }
    assert!(
        t.from_meta(&meta, "sql", None, Mode::ContextDependent)
            .unwrap_err()
            .message
            .contains("deferred iterator")
    );
    assert!(
        t.translate(SQL, "sql", "javascript@es5", Mode::ContextDependent)
            .unwrap_err()
            .message
            .contains("ECMAScript 2015")
    );
    assert!(
        expression(
            "people.filter(p => keep(p)).map(p => project(p));",
            "javascript"
        )
        .node("source")
        .unwrap()
        .is("Query")
    );
    let meta = t
        .to_meta(
            "Let values be the values of person for each person in people where true.",
            "english",
        )
        .unwrap();
    assert!(
        meta.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .is("Query")
    );
}

#[test]
fn python_generator_shares_call_parentheses_only_for_a_sole_deferred_argument() {
    let source = "sum(x * 2 for x in xs if x > 0)";
    let explicit = "sum((x * 2 for x in xs if x > 0))";
    let call = expression(source, "python");
    assert_eq!(call.nodes("arguments")[0].flag("eager"), Some(false));
    assert!(same_meaning(&call, &expression(explicit, "python")));
    assert_eq!(
        expression("sum([x for x in xs])", "python").nodes("arguments")[0].flag("eager"),
        Some(true)
    );
    assert_eq!(
        expression("sum((x for x in xs), 0)", "python")
            .nodes("arguments")
            .len(),
        2
    );
    assert_eq!(
        expression(r#"f("for", ")", "(")"#, "python")
            .nodes("arguments")
            .len(),
        3
    );
    assert_eq!(
        Translator::new()
            .translate(
                &format!("print({source})"),
                "python",
                "python",
                Mode::default()
            )
            .unwrap(),
        format!("print({explicit})\n")
    );
}

#[test]
fn python_generator_rejects_shared_parentheses_with_a_comma_or_keyword_argument() {
    let translator = Translator::new();
    for source in [
        "sum(x for x in xs, 0)",
        "sum(x for x in xs,)",
        "sum(1, x for x in xs)",
        "f(v=x for x in xs)",
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn direct_callbacks_keep_projection_order_and_evaluation_strategy() {
    let t = Translator::new();
    let eager = t.to_meta("SELECT y, x FROM points AS pt;", "sql").unwrap();
    for id in ["javascript@es5", "php", "php@7", "php@5"] {
        let output = t.from_meta(&eager, id, None, Mode::default()).unwrap();
        assert!(
            same_meaning(&eager, &t.to_meta(&output, id).unwrap()),
            "{output}"
        );
        assert!(!output.contains("=>"));
    }
    let lazy = t
        .to_meta("from person in people select person.Name;", "csharp")
        .unwrap();
    for id in ["javascript", "javascript@es6", "typescript", "php", "php@7"] {
        let output = t.from_meta(&lazy, id, None, Mode::default()).unwrap();
        assert!(
            same_meaning(&lazy, &t.to_meta(&output, id).unwrap()),
            "{output}"
        );
        assert!(t.to_meta(&output.replace("yield ", "return "), id).is_err());
    }
}

#[test]
fn pre_generator_iterators_keep_scopes_and_consume_one_row_per_call() {
    let t = Translator::new();
    for id in ["javascript@es5", "php@5"] {
        for source in ["(x for x in xs)", r#"([x["a"],x["b"]] for x in rows)"#] {
            let original = t.to_meta(source, "python").unwrap();
            let output = t.from_meta(&original, id, None, Mode::default()).unwrap();
            assert!(
                same_meaning(&original, &t.to_meta(&output, id).unwrap()),
                "{output}"
            );
            assert!(!output.contains("yield") && !output.contains("function*"));
            assert!(t.to_meta(&output.replace("++", "--"), id).is_err());
        }
    }
}

#[test]
fn direct_callbacks_reject_computed_selectors_and_invalid_bindings() {
    let t = Translator::new();
    for id in ["javascript", "javascript@es5", "typescript", "php", "php@5"] {
        for source in [
            "(f(x) for x in xs)",
            "(x for x in xs if x > 1)",
            "(x for x in read())",
        ] {
            assert!(t.translate(source, "python", id, Mode::default()).is_err());
        }
    }
    let php = t
        .translate("SELECT age FROM people;", "sql", "php", Mode::default())
        .unwrap();
    assert!(
        t.to_meta(&php.replace("return $row", "return row"), "php")
            .is_err()
    );
}

#[test]
fn lua_packed_projections_keep_nil_distinct_from_exhaustion() {
    let t = Translator::new();
    let eager = t.to_meta("SELECT y, x FROM points AS pt;", "sql").unwrap();
    let lazy = t
        .to_meta("from person in people select person.Name;", "csharp")
        .unwrap();
    for id in ["lua", "lua@5.1", "lua@5.3"] {
        let table = t.from_meta(&eager, id, None, Mode::default()).unwrap();
        let iterator = t.from_meta(&lazy, id, None, Mode::default()).unwrap();
        assert!(table.contains("{ n = #_values }"));
        assert!(table.contains(r#"{ n = 2, pt["y"], pt["x"] }"#), "{table}");
        assert!(
            iterator.contains(r#"return _index, person["Name"]"#),
            "{iterator}"
        );
        assert!(same_meaning(&eager, &t.to_meta(&table, id).unwrap()));
        assert!(same_meaning(&lazy, &t.to_meta(&iterator, id).unwrap()));
        assert!(t.to_meta(&table.replace("n = 2", "n = 1"), id).is_err());
        assert!(
            t.to_meta(&iterator.replace("_index + 1", "_index + 2"), id)
                .is_err()
        );
        assert!(
            t.translate("SELECT x + 1 FROM points;", "sql", id, Mode::default())
                .is_err()
        );
    }
}

#[test]
fn keyed_maps_keep_ordered_columns_and_evaluation_strategy() {
    let t = Translator::new();
    for id in ["scala", "scala@2.9", "scala@2.10", "perl", "dart", "groovy"] {
        for (source, from) in [
            ("SELECT y, x FROM points AS pt;", "sql"),
            ("from person in people select person.Name;", "csharp"),
            ("[row for row in rows]", "python"),
        ] {
            let original = t.to_meta(source, from).unwrap();
            let output = t.from_meta(&original, id, None, Mode::default()).unwrap();
            assert!(
                same_meaning(&original, &t.to_meta(&output, id).unwrap()),
                "{output}"
            );
        }
        for source in [
            "SELECT x + 1 FROM points;",
            "SELECT x FROM points WHERE y = 2;",
        ] {
            assert!(t.translate(source, "sql", id, Mode::default()).is_err());
        }
    }
    let lazy = t
        .translate(
            "from person in people select person.Name;",
            "csharp",
            "perl",
            Mode::default(),
        )
        .unwrap();
    assert!(
        t.to_meta(&lazy.replace("$_index++", "$_index"), "perl")
            .is_err()
    );
}

fn scoped_round_trip(t: &Translator, meta: &Node, target: &str) {
    let written = t
        .from_meta(meta, target, None, Mode::ContextDependent)
        .unwrap();
    assert!(
        same_meaning(meta, &t.to_meta(&written, target).unwrap()),
        "{target}: {written}"
    );
}

#[test]
fn successive_conditions_keep_ordered_fields_and_scoped_predicates() {
    let t = Translator::new();
    let python = "[[r.a, r.b] for r in rows if r.a > 1 if r.b < 4]";
    let linq =
        "(from r in rows where r.a > 1 where r.b < 4 select new object[] {r.a, r.b}).ToArray();";
    let meta = t.to_meta(python, "python").unwrap();
    assert!(same_meaning(&meta, &t.to_meta(linq, "csharp").unwrap()));
    assert_eq!(
        expression(python, "python")
            .node("condition")
            .unwrap()
            .str("operator"),
        Some("and")
    );
    let sql_meta = t
        .to_meta("SELECT a, b FROM rows AS r WHERE a > 1 AND b < 4;", "sql")
        .unwrap();
    for target in ["python", "javascript", "typescript", "csharp"] {
        scoped_round_trip(&t, &meta, target);
        scoped_round_trip(&t, &sql_meta, target);
    }
    for target in ["sql", "english"] {
        scoped_round_trip(&t, &sql_meta, target);
    }
    for target in natural_language_ids() {
        scoped_round_trip(&t, &meta, target);
    }
}

#[test]
fn reflection_inside_queries_stays_distinct_from_string_keys() {
    let t = Translator::new();
    let source = "[p.__doc__ for p in people if type(p) if p.age > 2]";
    let value = expression(source, "python");
    assert_eq!(
        value.node("projection").unwrap().str("aspect"),
        Some("documentation")
    );
    assert_eq!(
        value
            .node("condition")
            .unwrap()
            .node("left")
            .unwrap()
            .str("aspect"),
        Some("type")
    );
    assert!(
        expression(r#"[p["__doc__"] for p in people]"#, "python")
            .node("projection")
            .unwrap()
            .is("Index")
    );
    let meta = t.to_meta(source, "python").unwrap();
    for target in ["python", "javascript", "javascript@es6", "typescript"] {
        scoped_round_trip(&t, &meta, target);
        let written = t
            .from_meta(&meta, target, None, Mode::ContextDependent)
            .unwrap();
        assert!(!written.contains(".flatMap("), "{target}: {written}");
    }
    for target in natural_language_ids() {
        scoped_round_trip(&t, &meta, target);
    }
    for target in ["sql", "csharp"] {
        assert!(
            t.from_meta(&meta, target, None, Mode::ContextDependent)
                .is_err()
        );
    }
    for projection in ["type(p)", "p.__doc__"] {
        let meta = t
            .to_meta(&format!("[{projection} for p in people]"), "python")
            .unwrap();
        for target in ["javascript", "typescript"] {
            scoped_round_trip(&t, &meta, target);
        }
    }
}

#[test]
fn conditional_queries_require_singleton_results_empty_skips_and_exact_chunk_extraction() {
    assert!(
        expression(
            "people.map(p => keep(p) ? [p] : []).filter(c => c.length).map(c => c[1]);",
            "javascript"
        )
        .node("source")
        .unwrap()
        .is("Call")
    );
    assert!(
        expression(
            "people.map(p => keep(p) ? [p] : []).filter(c => c.other).map(c => c[0]);",
            "javascript"
        )
        .node("source")
        .unwrap()
        .is("Call")
    );
    for source in [
        "people.flatMap(p => keep(p) ? [p, p] : []);",
        "people.flatMap(p => keep(p) ? [p] : [null]);",
    ] {
        assert!(expression(source, "javascript").is("Call"), "{source}");
    }
}

#[test]
fn range_names_bind_after_the_source_and_preserve_free_map_names() {
    for (prefix, variable, aspect) in [
        ("", "type", "type"),
        ("from inspect import getsource as read\n", "read", "source"),
    ] {
        let q = expression(
            &format!(
                "{prefix}[{variable}(x) for {variable} in {variable}(items) if {variable}(x)]"
            ),
            "python",
        );
        assert_eq!(q.node("source").unwrap().str("aspect"), Some(aspect));
        assert!(q.node("condition").unwrap().is("Call"));
        assert!(q.node("projection").unwrap().is("Call"));
    }
    let q = expression("items.filter(x => x > 1).map(y => y + x);", "javascript");
    assert!(q.node("source").unwrap().is("Query"));
    assert_eq!(q.str("variable"), Some("y"));
    assert_eq!(
        q.node("projection")
            .unwrap()
            .node("right")
            .unwrap()
            .str("name"),
        Some("x")
    );
}
