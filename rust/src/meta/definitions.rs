//! Finite sets of concepts defined by positive, recursive links.
//! A definition can add members but never remove them. A fixed point
//! therefore exists even when two sets include each other.
use super::links::{Link, fields, named, read_relations, references, value};
use std::collections::{BTreeMap, BTreeSet};

pub(super) const SOURCE: &str = include_str!("../../../data/ontology/definitions.lino");

pub(super) const STREAM_OPERATIONS: &str =
    include_str!("../../../data/ontology/stream-operations.lino");
pub(super) const ARRAY_OPERATIONS: &str =
    include_str!("../../../data/ontology/array-operations.lino");

pub(crate) fn document(source: &str, name: &str) -> Result<Link, String> {
    let mut roots =
        read_relations(links_notation::parse_lino_to_links(source).map_err(|e| e.to_string())?);
    if roots.len() != 1 {
        return Err(format!("Expected a single {name} document"));
    }
    let root = roots.remove(0);
    let (label, values) = named(&root)?;
    if label != name || values.is_empty() {
        return Err(format!("Expected a nonempty {name} document"));
    }
    Ok(root)
}

pub(super) fn binding_values(links: &[Link]) -> Result<Vec<String>, String> {
    let row = fields(links)?;
    for key in row.keys() {
        if !matches!(*key, "form" | "literal" | "languages") {
            return Err(format!("Unknown binding field {key}"));
        }
    }
    let form = value(&row, "form")?;
    let spelling = value(&row, "literal")?;
    let kind = form
        .strip_prefix("bind-")
        .ok_or_else(|| format!("Unknown binding form {form}"))?;
    if spelling.is_empty() {
        return Err("Expected a binding spelling".into());
    }
    let mut result = vec![kind.to_owned(), spelling];
    if let Some(languages) = row.get("languages") {
        if languages.is_empty() {
            return Err("Expected binding languages".into());
        }
        result.extend(references(languages)?);
    }
    Ok(result)
}

type Sets = BTreeMap<String, BTreeSet<String>>;
type Parents = BTreeMap<String, String>;

enum Expression {
    Terms(Vec<String>),
    Include(Vec<String>),
    Union(Vec<Self>),
    Children(Box<Self>),
}

impl Expression {
    fn read(
        link: &Link,
        path: &str,
        parents: &Parents,
        sets: &Sets,
        depth: usize,
    ) -> Result<Self, String> {
        let (id, values) = named(link)?;
        let here = format!("{path}/{id}");
        if depth > 64 || values.is_empty() {
            return Err(format!(
                "{here}: invalid definition depth or empty expression"
            ));
        }
        let child = |link: &Link| Self::read(link, &here, parents, sets, depth + 1);
        match id {
            "terms" | "include" => {
                let names = references(values)?;
                for name in &names {
                    let defined = if id == "terms" {
                        parents.contains_key(name)
                    } else {
                        sets.contains_key(name)
                    };
                    if !defined {
                        return Err(format!("{here}: {name} is not defined"));
                    }
                }
                Ok(if id == "terms" {
                    Self::Terms(names)
                } else {
                    Self::Include(names)
                })
            }
            "union" => Ok(Self::Union(
                values.iter().map(child).collect::<Result<_, _>>()?,
            )),
            "children" if values.len() == 1 => Ok(Self::Children(Box::new(child(&values[0])?))),
            _ => Err(format!("{here}: unknown expression or invalid arity")),
        }
    }

    fn evaluate(&self, sets: &Sets, children: &Sets) -> BTreeSet<String> {
        match self {
            Self::Terms(names) => names.iter().cloned().collect(),
            Self::Include(names) => names
                .iter()
                .flat_map(|name| sets[name].iter().cloned())
                .collect(),
            Self::Union(parts) => parts
                .iter()
                .flat_map(|part| part.evaluate(sets, children))
                .collect(),
            Self::Children(expression) => expression
                .evaluate(sets, children)
                .iter()
                .filter_map(|name| children.get(name))
                .flatten()
                .cloned()
                .collect(),
        }
    }
}

pub(super) fn resolve(
    source: &str,
    parents: &Parents,
) -> Result<Vec<(String, Vec<String>)>, String> {
    let root = document(source, "definitions")?;
    let links = named(&root)?.1;
    let mut sets = Sets::new();
    let mut children = Sets::new();
    for (name, parent) in parents {
        if name != parent {
            children
                .entry(parent.clone())
                .or_default()
                .insert(name.clone());
        }
    }
    for link in links {
        let (name, body) = named(link)?;
        if parents.contains_key(name)
            || body.len() != 1
            || sets.insert(name.to_owned(), BTreeSet::new()).is_some()
        {
            return Err(format!("{name}: expected one distinct definition"));
        }
    }
    let mut expressions = Vec::new();
    for link in links {
        let (name, body) = named(link)?;
        expressions.push((name, Expression::read(&body[0], name, parents, &sets, 0)?));
    }
    loop {
        let mut changed = false;
        for (name, expression) in &expressions {
            let additions = expression.evaluate(&sets, &children);
            let members = sets.get_mut(*name).expect("declared definition");
            let size = members.len();
            members.extend(additions);
            changed |= size != members.len();
        }
        if !changed {
            break;
        }
    }
    expressions
        .into_iter()
        .map(|(name, _)| {
            let members = sets.remove(name).expect("declared definition");
            if members.is_empty() {
                return Err(format!("{name}: no grounded members"));
            }
            Ok((name.to_owned(), members.into_iter().collect()))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::meta::ontology::{library_spellings, ontology};

    fn parents() -> Parents {
        [
            ("concept", "concept"),
            ("value", "concept"),
            ("number", "value"),
            ("natural", "number"),
        ]
        .into_iter()
        .map(|(name, parent)| (name.into(), parent.into()))
        .collect()
    }

    #[test]
    fn recursive_definitions_use_the_least_grounded_set() {
        let source = "definitions:
  descendants:
    children
      include family
  family:
    union
      terms value
      include descendants
";
        let sets = resolve(source, &parents()).unwrap();
        assert_eq!(sets[0].1, ["natural", "number"]);
        assert_eq!(sets[1].1, ["natural", "number", "value"]);
        let terms = ontology();
        let languages = crate::translator::languages();
        let mut ids = languages
            .iter()
            .map(|language| language.id)
            .collect::<Vec<_>>();
        ids.sort_unstable();
        assert_eq!(
            terms.get("binding-languages").unwrap().first("members"),
            ids
        );
        assert!(
            terms
                .get("field-sorts")
                .unwrap()
                .first("members")
                .iter()
                .any(|id| id == "CountingLoop")
        );
    }

    #[test]
    fn rejects_dangling_nested_and_ungrounded_references() {
        for body in [
            "  sample:\n    union\n      terms value\n      children\n        terms missing",
            "  sample:\n    include missing",
            "  first:\n    include second\n  second:\n    include first",
            "  sample:\n    terms value\n  sample:\n    terms number",
            "  value:\n    terms number",
            "  sample:\n    terms\n      number missing",
            "  sample:\n    unknown value",
            "  sample:\n    terms value\nextra: missing",
        ] {
            assert!(
                resolve(&format!("definitions:\n{body}\n"), &parents()).is_err(),
                "{body}"
            );
        }
    }

    #[test]
    fn distinguishes_carried_fields_from_relations() {
        let terms = ontology();
        for (kind, field, sort) in [
            ("ReferenceFragment", "binding", "AddressBinding"),
            ("SourceItem", "field", "word"),
            ("SourceItem", "start", "count"),
            ("CField", "spelling", "word"),
            ("ReadFilePrint", "c", "word"),
            ("ReadFilePrint", "k", "Text"),
            ("ReadFileLinesReverse", "c", "word"),
            ("ReadFileLinesReverse", "k", "Text"),
            ("ReadFileLinesReverse", "y", "word"),
        ] {
            assert_eq!(terms.field_sort(kind, field).as_deref(), Some(sort));
        }
        assert_eq!(
            library_spellings("byte-length", "native-call", Some("cpp")),
            ["std::strlen"]
        );
    }

    #[test]
    fn binding_fields_preserve_lexical_terminals_only() {
        let row = |text: &str| {
            let root = document(
                &format!("binding:\n  form bind-stream\n  literal 'std::cout'\n  {text}\n"),
                "binding",
            )?;
            binding_values(named(&root)?.1)
        };
        assert_eq!(
            row("languages cpp").unwrap(),
            ["stream", "std::cout", "cpp"]
        );
        assert!(row("typo cpp").is_err());
        assert!(row("languages\n    cpp missing").is_err());
    }
}
