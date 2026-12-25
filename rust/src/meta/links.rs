use links_notation::LiNo;
use std::collections::BTreeMap;

pub(crate) type Link = LiNo<String>;
pub(crate) type Fields<'a> = BTreeMap<&'a str, &'a [Link]>;

/// Project a reference-headed relation into the local field view used by
/// readers. Only use this for schemas in which anonymous tuples are relations.
pub(crate) fn read_relations(links: Vec<Link>) -> Vec<Link> {
    links
        .into_iter()
        .map(|link| match link {
            LiNo::Link { mut id, mut values } => {
                if id.is_none()
                    && let Some(LiNo::Ref(head)) = values.first()
                {
                    id = Some(head.clone());
                    values.remove(0);
                }
                LiNo::Link {
                    id,
                    values: read_relations(values),
                }
            }
            reference => reference,
        })
        .collect()
}

/// The label of a link: its reference or its id.
pub(crate) fn label_of(link: &Link) -> &str {
    match link {
        LiNo::Ref(reference) => reference,
        LiNo::Link { id, .. } => id.as_deref().unwrap_or_default(),
    }
}

/// The values of a link (empty for a reference).
pub(crate) fn values_of(link: &Link) -> &[Link] {
    match link {
        LiNo::Ref(_) => &[],
        LiNo::Link { values, .. } => values,
    }
}

/// The first root link of a Links Notation document.
pub(crate) fn parse_root(source: &str) -> Result<Link, String> {
    links_notation::parse_lino_to_links(source)
        .map_err(|error| error.to_string())?
        .into_iter()
        .next()
        .ok_or_else(|| "An empty document".to_owned())
}

pub(crate) fn named(link: &Link) -> Result<(&str, &[Link]), String> {
    match link {
        LiNo::Link {
            id: Some(id),
            values,
        } => Ok((id, values)),
        _ => Err("Expected a named link".into()),
    }
}

pub(crate) fn children<'a>(link: &'a Link, expected: &str) -> Result<&'a [Link], String> {
    let (id, values) = named(link)?;
    if id != expected {
        return Err(format!("Expected a {expected} link, received {id}"));
    }
    Ok(values)
}

pub(crate) fn fields(values: &[Link]) -> Result<Fields<'_>, String> {
    let mut fields = BTreeMap::new();
    for value in values {
        let (id, children) = named(value)?;
        if fields.insert(id, children).is_some() {
            return Err(format!("Duplicate field {id}"));
        }
    }
    Ok(fields)
}

pub(crate) fn elements<'a>(fields: &Fields<'a>, name: &str) -> Result<&'a [Link], String> {
    fields
        .get(name)
        .copied()
        .ok_or_else(|| format!("Missing {name}"))
}

pub(crate) fn references(values: &[Link]) -> Result<Vec<String>, String> {
    values
        .iter()
        .map(|value| match value {
            LiNo::Ref(reference) => Ok(reference.clone()),
            _ => Err("Expected a reference".into()),
        })
        .collect()
}

pub(crate) fn reference(values: &[Link]) -> Result<String, String> {
    match values {
        [LiNo::Ref(reference)] => Ok(reference.clone()),
        _ => Err("Expected exactly one reference".into()),
    }
}

pub(crate) fn value(fields: &Fields, name: &str) -> Result<String, String> {
    reference(elements(fields, name)?)
}
