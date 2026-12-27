use super::{Mode, Node, Translator, same_meaning, scoped_round_trip};

fn continuation(t: &Translator, source: &str) -> Node {
    let meta = t.to_meta(source, "csharp").unwrap();
    for target in ["python", "csharp", "english"] {
        scoped_round_trip(t, &meta, target);
    }
    meta
}

#[test]
fn each_continuation_binds_the_preceding_deferred_projection() {
    let t = Translator::new();
    let meta = continuation(
        &t,
        "(from r in rows where r.b > 0 select r.a into n \
         where n > 1 where n < 5 select n + 1 into x \
         select new object[] {x, x + 1}).ToArray();",
    );
    let python =
        "[[x, x + 1] for x in (n + 1 for n in (r.a for r in rows if r.b > 0) if n > 1 if n < 5)]";
    assert!(same_meaning(&meta, &t.to_meta(python, "python").unwrap()));
}

#[test]
fn reused_range_names_are_rebound_and_continuations_require_select() {
    let t = Translator::new();
    let source = "from r in rows select r.a into r where r > 1";
    let meta = continuation(&t, &format!("{source} select r;"));
    let written = t
        .from_meta(&meta, "csharp", None, Mode::ContextDependent)
        .unwrap();
    assert!(written.contains(" into r where r > 1"), "{written}");
    let python = "(r for r in (r.a for r in rows) if r > 1)";
    assert!(same_meaning(&meta, &t.to_meta(python, "python").unwrap()));
    assert!(t.to_meta(&format!("{source};"), "csharp").is_err());
}

#[test]
fn range_reuse_respects_eager_sources_and_surrounding_declarations() {
    let t = Translator::new();
    let nested = "[r for r in (x + 1 for x in (r.a for r in rows)) if r > 1]";
    for (source, expected) in [
        (nested, " into x select x + 1 into r where r > 1"),
        (
            "[x for x in [r.a for r in rows] if x > 1]",
            ".ToArray() where x > 1",
        ),
    ] {
        let meta = t.to_meta(source, "python").unwrap();
        let written = t
            .from_meta(&meta, "csharp", None, Mode::ContextDependent)
            .unwrap();
        assert!(written.contains(expected), "{written}");
        assert!(same_meaning(&meta, &t.to_meta(&written, "csharp").unwrap()));
    }
    let local = t
        .translate(
            &format!("r = 1\n{nested}"),
            "python",
            "csharp",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(
        !local.contains("from r ") && !local.contains("into r "),
        "{local}"
    );
}

fn inner_query(meta: &Node) -> &Node {
    meta.node("main").unwrap().nodes("statements")[0]
        .node("expression")
        .unwrap()
        .node("source")
        .unwrap()
}

#[test]
fn sql_truth_and_nullable_projection_survive_continuation() {
    let t = Translator::new();
    let sql = "SELECT a + 1 FROM rows AS r WHERE b > 0;";
    let linq = t
        .translate(sql, "sql", "csharp", Mode::ContextDependent)
        .unwrap();
    let meta = continuation(
        &t,
        &linq.replace(
            ").ToArray()",
            " into n select new object[] {n, n}).ToArray()",
        ),
    );
    let inner = inner_query(&meta);
    assert!(inner.node("condition").unwrap().is("SqlTruth"));
    assert!(inner.node("projection").unwrap().is("SqlBinary"));
}

#[test]
fn qualified_sql_stars_bind_to_the_visible_range_before_continuation() {
    let t = Translator::new();
    let sql = "SELECT P.* FROM people AS p WHERE p.age IS NOT NULL;";
    let meta = t.to_meta(sql, "sql").unwrap();
    assert!(same_meaning(
        &meta,
        &t.to_meta(&sql.replace("P.*", "*"), "sql").unwrap()
    ));
    let linq = t
        .from_meta(&meta, "csharp", None, Mode::ContextDependent)
        .unwrap();
    let selection = continuation(
        &t,
        &linq.replace(").ToArray()", r#" into p select p["age"]).ToArray()"#),
    );
    let inner = inner_query(&selection);
    assert!(inner.node("projection").unwrap().is_name("p"));

    let projection = |source| {
        super::expression(source, "sql")
            .node("projection")
            .unwrap()
            .clone()
    };
    assert!(projection(r#"SELECT "Staff.Today".* FROM people AS "staff.today";"#).is("Name"));
    assert_eq!(
        projection(r#"SELECT p."*" FROM people AS p;"#)
            .node("index")
            .unwrap()
            .str("value"),
        Some("*")
    );
    assert!(
        t.to_meta("SELECT people.* FROM people AS p;", "sql")
            .is_err()
    );
}

#[test]
fn projected_fields_are_read_before_testing_the_next_row() {
    let t = Translator::new();
    let source = "[[r.a, r.b] for r in rows if r.a > 0 if r.b < 4]";
    let meta = t.to_meta(source, "python").unwrap();
    for target in ["javascript", "javascript@es6", "typescript"] {
        let written = t
            .from_meta(&meta, target, None, Mode::ContextDependent)
            .unwrap();
        assert!(written.contains(" ? [["), "{written}");
        assert!(written.contains("]] : []).filter("), "{written}");
        assert!(same_meaning(&meta, &t.to_meta(&written, target).unwrap()));
    }
}
