//! Mirror scripts/parity/operators.mjs using the Rust ontology and translator.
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

fn canonical(program: &Node, value: &Node) -> Node {
    rewrite(program.clone(), |node| {
        if !node.is("Binary") {
            return node;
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

fn check(t: &Translator, source: &Node, profile: &str, id: &str) -> Result<(), String> {
    let text = t
        .from_meta(source, profile, None, Mode::ContextDependent)
        .map_err(|e| format!("write: {e}"))?;
    if text.trim().is_empty() {
        return Err("empty output".into());
    }
    let actual = t
        .to_meta(&text, profile)
        .map_err(|e| format!("read: {e}"))?;
    let value = printed(&actual).ok_or("missing Print")?;
    if let Some(diff) = meaning_difference(&canonical(source, value), &actual) {
        return Err(diff);
    }
    let expr = printed(source).unwrap();
    if expr.str("type") != value.str("type") {
        return Err(format!("wrong result type {:?}", value.str("type")));
    }
    let expected = operands(expr);
    let read = operands(value);
    if expected.len() != read.len() {
        return Err("wrong operand count".into());
    }
    for (i, (a, b)) in expected.into_iter().zip(read).enumerate() {
        if a.str("type") != b.str("type")
            && !(i == 1 && b.str("type") == Some("real") && promotes(expr, id))
        {
            return Err(format!("operand {i} has type {:?}", b.str("type")));
        }
    }
    Ok(())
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
    let mut failed = 0;
    let mut checked = 0;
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
            let start = checked;
            for (id, profile) in &profiles {
                if !surface.is_empty() && !surface.iter().any(|s| s == *id) {
                    continue;
                }
                checked += 1;
                if let Err(error) = check(&t, &source, profile, id) {
                    failed += 1;
                    if failed <= 40 {
                        eprintln!("{profile} {op}{types:?}: {error}");
                    }
                }
            }
            assert!(checked > start, "no profiles for {op}");
        }
    }
    assert!(checked > 0);
    assert_eq!(
        failed, 0,
        "{failed} of {checked} typed operator round trips failed"
    );
}
