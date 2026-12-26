//! Validate executable grammar production roles without the Node.js companion.
use super::Grammar;
use crate::meta::links::{children, fields, named, read_relations, reference};
use crate::meta::ontology::ontology;
use std::collections::BTreeMap;

pub(super) type Roles = BTreeMap<String, (String, String)>;

pub(super) fn read(grammar: &Grammar, language: &str, source: &str) -> Result<Roles, String> {
    let roots =
        read_relations(links_notation::parse_lino_to_links(source).map_err(|e| e.to_string())?);
    let [root] = roots.as_slice() else {
        return Err("Expected one production mapping".into());
    };
    let [header, rows @ ..] = children(root, "production-mapping")? else {
        return Err("Expected a mapping language".into());
    };
    if reference(children(header, "language")?)? != language {
        return Err(format!("Expected a production mapping for {language}"));
    }
    let mut roles = Roles::new();
    for (name, relations) in fields(rows)? {
        if grammar.rule(name).is_none() {
            return Err(format!("Unknown production {name}"));
        }
        let [relation] = relations else {
            return Err(format!("Expected one relation for production {name}"));
        };
        let (field, values) = named(relation)?;
        let value = reference(values)?;
        let valid = match field {
            "means" => ontology().has(&value) && !ontology().reaches(&value, "relation"),
            "surface" => value == language && ontology().reaches(&value, "language"),
            _ => false,
        };
        if !valid {
            return Err(format!("Invalid production mapping for {name}"));
        }
        roles.insert(
            name.to_owned(),
            (
                if field == "means" {
                    "concept"
                } else {
                    "surface"
                }
                .to_owned(),
                value,
            ),
        );
    }
    Ok(roles)
}
