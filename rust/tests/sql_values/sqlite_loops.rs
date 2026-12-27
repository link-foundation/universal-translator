use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn closed_loops_round_trip_through_sqlite() {
    let translator = Translator::new();
    for (file, from) in [
        ("hand-written/fizz-buzz.pl", "perl"),
        ("hand-written/fizz-buzz.rb", "ruby"),
        ("hand-written/greatest-common-divisor.py", "python"),
        ("hand-written/sum-of-squares.go", "go"),
        ("independent/repeat-a-string.py", "python"),
    ] {
        let path = format!("{}/examples/programs/{file}", env!("CARGO_MANIFEST_DIR"));
        let source = std::fs::read_to_string(path).unwrap();
        let report = check_equivalence(
            &translator,
            (&source, from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{file} {:?}", report.differences);
    }
}

#[test]
fn repetition_forwarding_preserves_parameter_order_and_effects() {
    let translator = Translator::new();
    let source =
        "def copies(n, token):\n    return token * n\n\nprint(copies(2, 'ab'))\nprint(3 * 'z')\n";
    let report = check_equivalence(
        &translator,
        (source, "python"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(
        translator
            .translate(
                &source.replace("return", "print(token)\n    return"),
                "python",
                "sql",
                Mode::Literal
            )
            .is_err()
    );
}

#[test]
fn sqlite_initializers_and_repeated_operands_exclude_state_copies() {
    use universal_translator::{ByteRange, TextLayout};
    let translator = Translator::new();
    let translate = |text: &str, from: &str, to: &str| {
        let options = Options {
            layout: TextLayout::Target,
            ..Options::default()
        };
        translator
            .translate_partial(text, from, to, options, false)
            .unwrap()
    };
    let source = "const alpha = 17;\nconsole.log(alpha - alpha);\n";
    let sql = translate(source, "javascript", "sql");
    let back = translate(&sql.text, "sql", "javascript");
    assert_eq!(back.text, source);
    let range = |start: usize, length: usize| ByteRange {
        start,
        end: start + length,
    };
    let value = sql.text.find("v_alpha - v_alpha").unwrap();
    for (left, right) in [
        (
            range(source.find("17").unwrap(), 2),
            range(sql.text.find("17").unwrap(), 2),
        ),
        (range(source.find("alpha -").unwrap(), 5), range(value, 7)),
        (
            range(source.rfind("alpha").unwrap(), 5),
            range(value + 10, 7),
        ),
    ] {
        let forward = sql
            .region_map
            .iter()
            .filter(|p| p.source == left)
            .map(|p| p.target);
        let inverse = back
            .region_map
            .iter()
            .filter(|p| p.target == left)
            .map(|p| p.source);
        assert!(forward.eq([right]));
        assert!(inverse.eq([right]));
    }
}

#[test]
fn repeated_pure_calls_keep_distinct_sql_transitions() {
    use universal_translator::TextLayout;
    let source = "function delta(a, b) { return a - b; }
const alpha = 17;
const beta = 23;
console.log(delta(beta, alpha));
console.log(delta(alpha, beta));
console.log(delta(beta, alpha));
console.log(delta(alpha, alpha));
";
    let translator = Translator::new();
    let options = Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    let sql = translator
        .translate_partial(source, "javascript", "sql", options, false)
        .unwrap();
    assert!(sql.complete);
    let mut cursor = 0;
    for (offset, _) in source.match_indices("console.log(delta(") {
        let start = offset + "console.log(delta(".len();
        let (left, right) = source[start..]
            .split_once(')')
            .unwrap()
            .0
            .split_once(", ")
            .unwrap();
        let expr = format!("(v_{left} - v_{right})");
        let column = cursor + sql.text[cursor..].find(&expr).unwrap() + 1;
        for (name, from, to) in [
            (left, start, column),
            (right, start + left.len() + 2, column + left.len() + 5),
        ] {
            let targets = sql
                .region_map
                .iter()
                .filter(|p| p.source.start == from && p.source.end == from + name.len())
                .map(|p| (p.target.start, p.target.end));
            assert!(targets.eq([(to, to + 2 + name.len())]));
        }
        cursor = column + expr.len() - 1;
    }
    for invalid in [
        source.replace("a - b", "a - alpha"),
        source.replace("a - b", "a"),
        source.replace("delta(beta, alpha)", "delta(beta, delta(beta, alpha))"),
        source.replace("delta(beta, alpha)", "delta(beta, Math.trunc(1 / alpha))"),
        format!(
            "{source}{}",
            "console.log(delta(beta, alpha));\n".repeat(61)
        ),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}
