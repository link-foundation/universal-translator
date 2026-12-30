use super::{Translator, same_meaning, scoped_round_trip};

#[test]
fn delimited_sqlite_names_preserve_qualifiers_and_literal_stars() {
    let t = Translator::new();
    for source in [
        r#"SELECT p."*" FROM [where] p WHERE p.[null] IS NULL;"#,
        "SELECT key.* FROM [where] key WHERE key.[*] > 2;",
        "SELECT [from].[*] FROM [where] [from] WHERE [from].[null] IS NULL;",
        "SELECT `a.b`.`a``b`, `a.b`.`*` FROM `where` AS `A.B`;",
        r#"SELECT [p].* FROM [where] AS "p" WHERE p.[*] > 0;"#,
        r#"SELECT true."*" FROM [where] AS [true] WHERE true.[*] > 1;"#,
        "SELECT false.[*], TRUE FROM [where] AS false;",
    ] {
        let meta = t.to_meta(source, "sql").unwrap();
        scoped_round_trip(&t, &meta, "sql");
    }
}

#[test]
fn hidden_qualifiers_and_incomplete_sqlite_delimiters_fail() {
    let t = Translator::new();
    for source in [
        "SELECT [where].[*] FROM [where] [from];",
        "SELECT [where].* FROM [where] p;",
        "SELECT * FROM people JOIN;",
        "SELECT * FROM people LIMIT;",
        "SELECT * FROM people WHERE;",
        "SELECT `where`.* FROM [where] AS `from`;",
        "SELECT [*] FROM [where] AS [missing;",
        "SELECT [*] FROM `missing;",
    ] {
        assert!(t.to_meta(source, "sql").is_err(), "{source}");
    }
}

#[test]
fn bare_relation_alias_matches_explicit_as_across_host_queries() {
    let t = Translator::new();
    let source = "SELECT p.age FROM people p WHERE p.age > 1;";
    let meta = t.to_meta(source, "sql").unwrap();
    let explicit = source.replace("people p", "people AS p");
    assert!(same_meaning(&meta, &t.to_meta(&explicit, "sql").unwrap()));
    for target in ["sql", "python", "javascript", "csharp", "english"] {
        scoped_round_trip(&t, &meta, target);
    }
}

#[test]
fn output_labels_preserve_case_and_allow_qualified_inputs_with_the_same_name() {
    let t = Translator::new();
    let source = r#"SELECT p.age + 1 Years, p."*" [from], p.age AS "name""tag" FROM people p WHERE p.years > 1;"#;
    let explicit = source
        .replace("1 Years", "1 AS Years")
        .replace(r#""*" [from]"#, r#""*" AS [from]"#);
    let meta = t.to_meta(source, "sql").unwrap();
    assert!(same_meaning(&meta, &t.to_meta(&explicit, "sql").unwrap()));
    scoped_round_trip(&t, &meta, "sql");
    let written = t
        .from_meta(&meta, "sql", None, super::Mode::ContextDependent)
        .unwrap();
    assert!(written.contains(r#" AS "Years""#), "{written}");
    assert!(written.contains(r#" AS "from""#), "{written}");
    assert!(written.contains(r#" AS "name""tag""#), "{written}");
    assert!(
        t.from_meta(&meta, "python", None, super::Mode::ContextDependent)
            .is_err()
    );
}

#[test]
fn schema_dependent_output_aliases_and_unsupported_modifiers_fail() {
    let t = Translator::new();
    for source in [
        "SELECT age + 1 years FROM people WHERE YEARS > 1;",
        "SELECT age AS [a.b] FROM people WHERE [A.B] > 1;",
        "SELECT DISTINCT age FROM people;",
        "SELECT age ISNULL FROM people;",
        "SELECT age AS FROM people;",
        "SELECT age FROM people AS WHERE;",
        "SELECT p.* fields FROM people p;",
    ] {
        assert!(t.to_meta(source, "sql").is_err(), "{source}");
    }
}
