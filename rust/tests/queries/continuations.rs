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
    let meta = t.to_meta(&format!("{source} select r;"), "csharp").unwrap();
    let python = "(r for r in (r.a for r in rows) if r > 1)";
    assert!(same_meaning(&meta, &t.to_meta(python, "python").unwrap()));
    assert!(t.to_meta(&format!("{source};"), "csharp").is_err());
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
    let inner = meta.node("main").unwrap().nodes("statements")[0]
        .node("expression")
        .unwrap()
        .node("source")
        .unwrap();
    assert!(inner.node("condition").unwrap().is("SqlTruth"));
    assert!(inner.node("projection").unwrap().is("SqlBinary"));
}
