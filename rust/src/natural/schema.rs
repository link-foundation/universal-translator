//! Production meanings and capture sorts shared with the JavaScript engine.
use crate::meta::definitions::document;
use crate::meta::links::{Link, label_of, values_of};
use crate::meta::ontology::ontology;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

static ROOT: LazyLock<Link> = LazyLock::new(|| {
    document(
        include_str!("../../../data/ontology/natural-syntax.lino"),
        "natural-syntax",
    )
    .expect("embedded natural syntax")
});

fn productions() -> &'static [Link] {
    let section = values_of(&ROOT)
        .iter()
        .find(|section| label_of(section) == "productions")
        .expect("natural productions");
    values_of(section)
}

/// The capture links also specify the order of the operation arguments.
pub(super) fn evaluations() -> impl Iterator<Item = (&'static str, &'static str, Vec<&'static str>)>
{
    productions().iter().filter_map(|entry| {
        let field = |key: &str| values_of(entry).iter().find(|field| label_of(field) == key);
        let operation = label_of(&values_of(field("evaluate")?)[0]);
        let captures = values_of(field("captures")?).iter().map(label_of).collect();
        Some((label_of(entry), operation, captures))
    })
}

pub(super) fn object_templates() -> impl Iterator<Item = (&'static str, Vec<&'static str>)> {
    productions().iter().filter_map(|entry| {
        let key = label_of(entry);
        if !key.starts_with("object-") {
            return None;
        }
        let roles = values_of(entry)
            .iter()
            .find(|field| label_of(field) == "captures")?;
        Some((key, values_of(roles).iter().map(label_of).collect()))
    })
}

static SORTS: LazyLock<HashMap<&'static str, &'static str>> = LazyLock::new(|| {
    let mut result = HashMap::new();
    for entry in productions() {
        if label_of(entry) == "note" {
            continue;
        }
        for field in values_of(entry)
            .iter()
            .filter(|field| label_of(field) == "captures")
        {
            for role in values_of(field) {
                let sort = label_of(&values_of(role)[0]);
                if let Some(previous) = result.insert(label_of(role), sort) {
                    assert_eq!(previous, sort, "Conflicting natural capture sort");
                }
            }
        }
    }
    result
});

pub(super) fn capture_sort(role: &str) -> Option<&'static str> {
    SORTS.get(role).copied()
}

pub(super) fn derive(name: &str, bindings: &[(&str, String)]) -> String {
    fn evaluate(
        link: &Link,
        rules: &[Link],
        bindings: &[(&str, String)],
        path: &mut HashSet<String>,
    ) -> String {
        assert!(path.len() <= 128, "Natural derivation depth limit exceeded");
        let values = values_of(link);
        match label_of(link) {
            "literal" => label_of(&values[0]).to_owned(),
            "capture" => format!("{{{}}}", label_of(&values[0])),
            "sequence" => values
                .iter()
                .map(|value| evaluate(value, rules, bindings, path))
                .collect(),
            "reference" => {
                let target = label_of(&values[0]);
                let mut text =
                    if let Some((_, text)) = bindings.iter().find(|(name, _)| *name == target) {
                        text.clone()
                    } else {
                        assert!(
                            path.insert(target.into()),
                            "Cyclic natural derivation {target}"
                        );
                        let rule = rules
                            .iter()
                            .find(|rule| label_of(rule) == target)
                            .expect("defined natural derivation");
                        let result = evaluate(&values_of(rule)[0], rules, bindings, path);
                        path.remove(target);
                        result
                    };
                for alias in &values[1..] {
                    text = text.replace(
                        &format!("{{{}}}", label_of(alias)),
                        &format!("{{{}}}", label_of(&values_of(alias)[0])),
                    );
                }
                text
            }
            other => panic!("Unknown embedded natural derivation {other}"),
        }
    }
    let rules = values_of(
        values_of(&ROOT)
            .iter()
            .find(|section| label_of(section) == "derivations")
            .expect("natural derivations"),
    );
    let rule = rules
        .iter()
        .find(|rule| label_of(rule) == name)
        .expect("defined natural derivation");
    evaluate(
        &values_of(rule)[0],
        rules,
        bindings,
        &mut HashSet::from([name.into()]),
    )
}

pub(super) fn technical(quotes: (&str, &str), name: &str, captures: &[&str]) -> String {
    let arguments = if captures.is_empty() {
        derive("no-arguments", &[])
    } else {
        captures
            .iter()
            .map(|value| derive("argument", &[("argument-value", format!("{{{value}}}"))]))
            .collect()
    };
    derive(
        "operation",
        &[
            ("quote-open", quotes.0.into()),
            ("quote-close", quotes.1.into()),
            ("operation-name", name.into()),
            ("operation-arguments", arguments),
        ],
    )
}

static CAPTURES: LazyLock<Result<HashMap<String, HashSet<String>>, String>> = LazyLock::new(|| {
    let root = &*ROOT;
    let mut result = HashMap::new();
    for section in values_of(root) {
        for entry in values_of(section) {
            if label_of(section) == "algebra" {
                for term in values_of(entry) {
                    if !ontology().reaches(label_of(term), "concept") {
                        return Err(format!("Undefined syntax term {}", label_of(term)));
                    }
                }
                continue;
            }
            if label_of(section) != "productions" {
                continue;
            }
            let mut captures = HashSet::new();
            for field in values_of(entry) {
                match label_of(field) {
                    "means" => {
                        for term in values_of(field) {
                            if !ontology().reaches(label_of(term), "concept") {
                                return Err(format!("Undefined syntax meaning {}", label_of(term)));
                            }
                        }
                    }
                    "captures" => {
                        for role in values_of(field) {
                            captures.insert(label_of(role).to_owned());
                            for sort in values_of(role) {
                                if !ontology().reaches(label_of(sort), "concept") {
                                    return Err(format!(
                                        "Undefined capture sort {}",
                                        label_of(sort)
                                    ));
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
            result.insert(label_of(entry).to_owned(), captures);
        }
    }
    Ok(result)
});

pub(super) fn validate_production(key: &str, variants: &[String]) -> Result<(), String> {
    let schema = CAPTURES.as_ref().map_err(Clone::clone)?;
    let expected = schema
        .get(key)
        .ok_or_else(|| format!("Natural definition: undefined production meaning {key}"))?;
    for text in variants {
        let mut captures = HashSet::new();
        for tail in text.split('{').skip(1) {
            let capture = tail.split('}').next().unwrap_or_default();
            if !captures.insert(capture.to_owned()) {
                return Err(format!(
                    "Natural definition: repeated capture {capture} in {key}"
                ));
            }
        }
        if &captures != expected {
            return Err(format!("Natural definition: invalid captures in {key}"));
        }
    }
    Ok(())
}

pub(super) fn has_production(key: &str) -> bool {
    CAPTURES
        .as_ref()
        .is_ok_and(|schema| schema.contains_key(key))
}
