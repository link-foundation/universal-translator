use super::{Translator, scoped_round_trip};

#[test]
fn delimited_sqlite_names_preserve_qualifiers_and_literal_stars() {
    let t = Translator::new();
    for source in [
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
        "SELECT `where`.* FROM [where] AS `from`;",
        "SELECT [*] FROM [where] AS [missing;",
        "SELECT [*] FROM `missing;",
    ] {
        assert!(t.to_meta(source, "sql").is_err(), "{source}");
    }
}
