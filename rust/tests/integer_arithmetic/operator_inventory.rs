//! Mirror scripts/parity/operators.mjs using the Rust ontology and translator.
//! The default rotates the target permutation per signature. Run a full row with
//! `UT_OPERATOR_FROM=python@2 cargo test --test integer_arithmetic typed_operators`
//! or set `UT_OPERATOR_FROM='*'` for every pair (quadratic in profile count).
//! `UT_OPERATOR_SHARD=1/8` alone selects every eighth source, starting with
//! the first registered profile, and translates each to all eligible targets.
use serde_json::Value as Json;
use universal_translator::formal::{languages::language_syntax, numbers::with_real_operands};
use universal_translator::meta::{
    Node, Value, binary, block, meaning_difference, name, number, ontology::ontology, rewrite,
};
use universal_translator::natural::natural_language_ids;
use universal_translator::translator::{languages, machine_target_ids};
use universal_translator::{Mode, Translator};

fn signatures<'a>(sorts: &'a [String], restricted: bool, samples: &'a Json) -> Vec<Vec<&'a str>> {
    if sorts.iter().any(|s| s == "any") {
        assert!(matches!(sorts,[left,right] if left=="any" && right=="any"));
        return samples
            .as_object()
            .unwrap()
            .keys()
            .filter(|s| !restricted || s.as_str() == "integer")
            .map(|s| vec![s.as_str(); 2])
            .collect();
    }
    let mut tuples = vec![vec![]];
    for sort in sorts {
        let choices = if sort == "number" {
            vec!["integer", "real"]
        } else {
            vec![sort.as_str()]
        };
        tuples = tuples
            .into_iter()
            .flat_map(|row| {
                choices.iter().map(move |&choice| {
                    let mut next = row.clone();
                    next.push(choice);
                    next
                })
            })
            .collect();
    }
    tuples
}

fn literal(samples: &Json, sort: &str, index: usize) -> Node {
    let sample = &samples[sort];
    let value = match &sample[index] {
        Json::Number(n) => Value::Number(n.as_f64().unwrap()),
        Json::Bool(b) => Value::Bool(*b),
        Json::String(s) => Value::Text(s.clone()),
        other => panic!("missing scalar sample for {sort}: {other}"),
    };
    Node::new(sample[0].as_str().unwrap())
        .with("value", value)
        .with("type", sort)
}

fn program(samples: &Json, op: &str, types: &[&str], result: &str) -> Node {
    let base = Node::new("Declaration")
        .with("name", "base")
        .with("mutable", false)
        .with("type", types[0])
        .with("value", literal(samples, types[0], 1));
    let left = name("base").with("type", types[0]);
    let expression = if types.len() == 1 {
        Node::new("Unary")
            .with("operator", op)
            .with("operand", left)
    } else {
        binary(op, left, literal(samples, types[1], 2))
    };
    let print = Node::new("Print")
        .with("newline", true)
        .with("value", expression.with("type", result));
    Node::new("Program")
        .with("comments", Vec::<Node>::new())
        .with("imports", Vec::<Node>::new())
        .with("functions", Vec::<Node>::new())
        .with("main", block(vec![base, print]))
}

fn printed(program: &Node) -> Option<&Node> {
    program
        .node("main")?
        .nodes("statements")
        .into_iter()
        .find(|s| s.is("Print"))?
        .node("value")
}

// The probe's dividend is a variable, so an integer quotient or remainder
// can produce negative zero on signed-zero targets.
fn needs_zero(source: &Node, from: &str, to: &str) -> bool {
    matches!(from, "c" | "cpp" | "objc")
        && matches!(to, "javascript" | "typescript")
        && printed(source).is_some_and(|expr| {
            expr.str("type") == Some("integer")
                && matches!(expr.str("operator"), Some("divide" | "remainder"))
        })
}

fn canonical(program: &Node, value: &Node, zero: bool) -> Node {
    rewrite(program.clone(), |node| {
        if !node.is("Binary") {
            return node;
        }
        if zero {
            return binary("add", node, number(0.0).with("type", "integer"))
                .with("type", "integer");
        }
        let args = || {
            vec![
                node.node("left").unwrap().clone(),
                node.node("right").unwrap().clone(),
            ]
        };
        match node.str("operator") {
            Some("concatenate") => Node::new("Interpolation").with("parts", args()),
            Some("equal" | "notEqual")
                if node.node("left").unwrap().str("type") == Some("text")
                    && value.node("left").is_some_and(|n| n.is("TextCompare")) =>
            {
                let compare = Node::new("TextCompare")
                    .with("arguments", args())
                    .with("type", "integer");
                node.with("left", compare)
                    .with("right", number(0.0).with("type", "integer"))
            }
            _ => node,
        }
    })
}

fn operands(value: &Node) -> Vec<&Node> {
    if value.is("Interpolation") {
        return value.nodes("parts");
    }
    if let Some(compare) = value.node("left").filter(|v| v.is("TextCompare")) {
        assert_eq!(compare.str("type"), Some("integer"));
        assert_eq!(value.node("right").unwrap().str("type"), Some("integer"));
        return compare.nodes("arguments");
    }
    ["operand", "left", "right"]
        .into_iter()
        .filter_map(|key| value.node(key))
        .collect()
}

fn promotes(expr: &Node, id: &str) -> bool {
    let op = expr.str("operator").unwrap();
    let right = expr.node("right").unwrap();
    if right.str("type") != Some("integer")
        || !right.is("Number")
        || (expr.node("left").unwrap().str("type") != Some("real") && op != "realDivide")
    {
        return false;
    }
    id == "agda"
        || (op != "power" && machine_target_ids().contains(&id))
        || language_syntax(id)
            .ok()
            .and_then(|syntax| with_real_operands(expr, &syntax))
            .is_some_and(|converted| converted.node("right").unwrap().str("type") == Some("real"))
}

fn read_checked(
    t: &Translator,
    source: &Node,
    profile: &str,
    id: &str,
    text: &str,
    origin: Option<(&str, &Node)>,
) -> Result<Node, String> {
    if text.trim().is_empty() {
        return Err("empty output".into());
    }
    let actual = t.to_meta(text, profile).map_err(|e| format!("read: {e}"))?;
    let value = printed(&actual).ok_or("missing Print")?;
    let zero = origin.is_some_and(|(from, _)| needs_zero(source, from, id));
    if let Some(diff) = meaning_difference(&canonical(source, value, zero), &actual) {
        return Err(diff);
    }
    let value = if zero {
        if value.str("type") != Some("integer")
            || value.node("right").and_then(|n| n.str("type")) != Some("integer")
        {
            return Err("wrong integer zero correction type".into());
        }
        value.node("left").ok_or("missing integer operation")?
    } else {
        value
    };
    let expr = printed(source).unwrap();
    if expr.str("type") != value.str("type") {
        return Err(format!("wrong result type {:?}", value.str("type")));
    }
    let expected = operands(expr);
    let read = operands(value);
    if expected.len() != read.len() {
        return Err("wrong operand count".into());
    }
    // A source may have already promoted the exact right-hand literal. Its
    // own round trip must have independently justified that promotion.
    let inherited = origin
        .and_then(|(_, meta)| printed(meta))
        .and_then(|n| n.node("right"))
        .is_some_and(|n| n.is("Number") && n.str("type") == Some("real"));
    for (i, (a, b)) in expected.into_iter().zip(read).enumerate() {
        if a.str("type") != b.str("type")
            && !(i == 1 && b.str("type") == Some("real") && (inherited || promotes(expr, id)))
        {
            return Err(format!("operand {i} has type {:?}", b.str("type")));
        }
    }
    Ok(actual)
}

#[test]
fn directed_integer_zero_correction_is_required() {
    let samples: Json =
        serde_json::from_str(include_str!("../fixtures/operator-samples.json")).unwrap();
    let t = Translator::new();
    for op in ["divide", "remainder"] {
        let source = program(&samples, op, &["integer", "integer"], "integer");
        for id in ["javascript", "typescript"] {
            let plain = t
                .from_meta(&source, id, None, Mode::ContextDependent)
                .unwrap();
            for from in ["c", "cpp", "objc"] {
                let origin = Some((from, &source));
                assert!(read_checked(&t, &source, id, id, &plain, origin).is_err());
                let corrected = t
                    .from_meta(&source, id, Some(from), Mode::ContextDependent)
                    .unwrap();
                read_checked(&t, &source, id, id, &corrected, origin).unwrap();
            }
        }
    }
}

#[derive(Default)]
struct Counts {
    direct: usize,
    translations: usize,
    failed: usize,
}

impl Counts {
    fn failure(&mut self, op: &str, types: &[&str], from: &str, to: &str, error: &str) {
        self.failed += 1;
        if self.failed <= 40 {
            eprintln!("{from} -> {to} {op}{types:?}: {error}");
        }
    }
}

// Rotating a nonzero offset is a bijection for any profile count. A
// surface with only one profile still exercises its explicit source ID.
fn targets(
    from: Option<&str>,
    profile: &str,
    index: usize,
    count: usize,
    signature: usize,
) -> std::ops::Range<usize> {
    match from {
        Some(row) if row == "*" || row == profile => 0..count,
        Some(_) => 0..0,
        None => {
            let offset = 1 + signature % count.saturating_sub(1).max(1);
            let target = (index + offset) % count;
            target..target + 1
        }
    }
}

#[test]
fn rotations_cover_every_distinct_edition_pair() {
    let profiles = ["python", "python@2", "python@3", "ruby"];
    let n = profiles.len();
    let mut pairs = std::collections::BTreeSet::new();
    for signature in 0..n - 1 {
        let mut visited = std::collections::BTreeSet::new();
        for (i, profile) in profiles.iter().enumerate() {
            for j in targets(None, profile, i, n, signature) {
                assert_ne!(i, j);
                assert!(visited.insert(j));
                assert!(pairs.insert((i, j)));
            }
            let selected = targets(Some("python@2"), profile, i, n, signature);
            assert_eq!(selected.len(), if i == 1 { n } else { 0 });
            assert_eq!(targets(Some("*"), profile, i, n, signature).len(), n);
        }
        assert_eq!(visited.len(), n);
    }
    assert_eq!(pairs.len(), n * (n - 1));
    assert_eq!(targets(None, "cpp", 0, 1, 0), 0..1);
}

#[derive(Clone, Copy)]
struct Shard {
    first: usize,
    total: usize,
}

impl Shard {
    fn parse(input: &str, profiles: usize) -> Option<Self> {
        let (part, total) = input.split_once('/')?;
        let part: usize = part.parse().ok()?;
        let total: usize = total.parse().ok()?;
        if !(1..=total).contains(&part) || total > profiles {
            return None;
        }
        Some(Self {
            first: part - 1,
            total,
        })
    }

    fn contains(self, index: usize) -> bool {
        index % self.total == self.first
    }
}

#[test]
fn shards_partition_global_sources_even_for_restricted_surfaces() {
    let n = 17;
    let shards: Vec<_> = (1..=8)
        .map(|part| Shard::parse(&format!("{part}/8"), n).unwrap())
        .collect();
    for index in 0..n {
        assert_eq!(shards.iter().filter(|s| s.contains(index)).count(), 1);
    }
    assert!(shards[0].contains(0) && shards[0].contains(16));
    for invalid in ["", "0/8", "1/0", "9/8", "2/18", "2/8/3"] {
        assert!(Shard::parse(invalid, n).is_none());
    }
}

struct Matrix<'a> {
    translator: &'a Translator,
    profiles: Vec<(usize, &'a str, &'a str)>,
    shard: Option<Shard>,
    from: Option<&'a str>,
    signature: usize,
}

impl Matrix<'_> {
    fn check(&self, source: &Node, op: &str, types: &[&str], counts: &mut Counts) {
        let t = self.translator;
        let mut origins = Vec::new();
        for &(_, id, profile) in &self.profiles {
            counts.direct += 1;
            let result = t
                .from_meta(source, profile, None, Mode::ContextDependent)
                .map_err(|e| format!("write: {e}"))
                .and_then(|text| {
                    read_checked(t, source, profile, id, &text, None).map(|meta| (text, meta))
                });
            match result {
                Ok(origin) => origins.push(Some(origin)),
                Err(error) => {
                    counts.failure(op, types, "Meta", profile, &error);
                    origins.push(None);
                }
            }
        }
        for (index, &(global, from_id, from)) in self.profiles.iter().enumerate() {
            if self.shard.is_some_and(|shard| !shard.contains(global)) {
                continue;
            }
            let Some((_, meta)) = &origins[index] else {
                continue;
            };
            for target in targets(self.from, from, index, self.profiles.len(), self.signature) {
                let (_, id, to) = self.profiles[target];
                counts.translations += 1;
                // Always run source-dependent rules with the exact edition.
                let text = match t.from_meta(meta, to, Some(from), Mode::ContextDependent) {
                    Ok(text) => text,
                    Err(e) => {
                        counts.failure(op, types, from, to, &format!("write: {e}"));
                        continue;
                    }
                };
                // Only reuse successful reads of byte-identical text under
                // the same target edition for this same typed signature.
                if !needs_zero(source, from_id, id)
                    && origins[target]
                        .as_ref()
                        .is_some_and(|(verified, _)| verified == &text)
                {
                    continue;
                }
                if let Err(error) = read_checked(t, source, to, id, &text, Some((from_id, meta))) {
                    counts.failure(op, types, from, to, &error);
                }
            }
        }
    }
}

#[test]
fn typed_operators_across_registered_profiles() {
    let samples: Json =
        serde_json::from_str(include_str!("../fixtures/operator-samples.json")).unwrap();
    let t = Translator::new();
    let mut profiles = vec![];
    for language in languages() {
        let id = language.id;
        profiles.push((id, id.to_string()));
        for version in language.versions {
            profiles.push((id, format!("{id}@{}", version.version)));
        }
    }
    profiles.extend(
        natural_language_ids()
            .into_iter()
            .map(|id| (id, id.to_owned())),
    );
    let unique: std::collections::BTreeSet<_> =
        profiles.iter().map(|(_, profile)| profile).collect();
    assert_eq!(unique.len(), profiles.len(), "duplicate profile");
    let from = std::env::var("UT_OPERATOR_FROM").ok();
    if let Some(row) = from.as_deref() {
        assert!(
            row == "*" || profiles.iter().any(|(_, profile)| profile == row),
            "unknown source {row}"
        );
    }
    let shard = std::env::var("UT_OPERATOR_SHARD").ok().map(|input| {
        assert!(
            from.as_deref().is_none_or(|row| row == "*"),
            "UT_OPERATOR_SHARD requires exhaustive mode"
        );
        Shard::parse(&input, profiles.len())
            .expect("expected UT_OPERATOR_SHARD=index/count, starting at 1")
    });
    let from = if shard.is_some() {
        Some("*")
    } else {
        from.as_deref()
    };
    let mut counts = Counts::default();
    let mut signature = 0;
    let ontology = ontology();
    for op in ontology.terms_under("operator") {
        if matches!(op, "unary-operator" | "binary-operator") {
            continue;
        }
        let entry = ontology.get(op).unwrap();
        let sorts = entry.first("operands");
        let surface = entry.first("surface");
        let unary = ontology.reaches(op, "unary-operator");
        assert!(unary || ontology.reaches(op, "binary-operator"));
        assert_eq!(sorts.len(), if unary { 1 } else { 2 }, "{op}");
        for types in signatures(sorts, !surface.is_empty(), &samples) {
            let result = match entry.first("yields")[0].as_str() {
                "number" | "any" => {
                    if types.contains(&"real") {
                        "real"
                    } else {
                        "integer"
                    }
                }
                other => other,
            };
            assert!(!samples[result].is_null());
            let source = program(&samples, op, &types, result);
            let eligible: Vec<_> = profiles
                .iter()
                .enumerate()
                .filter(|(_, (id, _))| surface.is_empty() || surface.iter().any(|s| s == *id))
                .map(|(global, (id, profile))| (global, *id, profile.as_str()))
                .collect();
            assert!(!eligible.is_empty(), "no profiles for {op}");
            Matrix {
                translator: &t,
                profiles: eligible,
                from,
                shard,
                signature,
            }
            .check(&source, op, &types, &mut counts);
            signature += 1;
        }
    }
    let Counts {
        direct,
        translations,
        failed,
    } = counts;
    eprintln!("{failed} failures across {direct} direct checks and {translations} translations");
    assert_eq!(failed, 0, "typed operator inventory failed");
    assert!(direct > 0 && translations > 0);
}
