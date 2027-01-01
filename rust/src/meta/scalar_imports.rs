//! Recognize closed scalar programs before SQL chooses a rounding strategy.
//! SQL and Agda provide their own runtimes for these Meta operations.
use super::{Node, Settings, walk};
use serde_json::Value as Json;
use std::sync::LazyLock;

static DATA: LazyLock<Json> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/scalar-imports.json"))
        .expect("scalar runtime imports")
});

pub(crate) fn lower(mut program: Node, settings: &Settings) -> Node {
    if !matches!(settings.to.as_str(), "agda" | "sql") || !program.is("Program") {
        return program;
    }
    let Some(imports) = program.get("imports").and_then(|value| value.as_list()) else {
        return program;
    };
    let Some(known) = DATA["imports"][settings.from.as_str()].as_array() else {
        return program;
    };
    if imports.is_empty()
        || !imports.iter().all(|item| {
            item.as_str()
                .is_some_and(|name| known.iter().any(|value| value == name))
        })
    {
        return program;
    }
    let nodes = DATA["nodes"].as_array().expect("scalar node kinds");
    let mut scalar = true;
    walk(&program, |node| {
        scalar &= nodes.iter().any(|kind| kind == node.kind.as_str());
    });
    if scalar {
        program.set("imports", Vec::<String>::new());
    }
    program
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::meta::same_meaning;
    use crate::{Mode, Translator};

    const SOURCE: &str =
        "#include <stdio.h>\nint main(void) { int base = 7; printf(\"%d\\n\", base + 2); }";

    #[test]
    fn translates_scalar_runtime_imports_before_planning() {
        let translator = Translator::new();
        let program = translator.to_meta(SOURCE, "c").unwrap();
        assert_eq!(program.texts("imports"), ["#include <stdio.h>"]);
        for target in ["sql", "agda"] {
            let result = translator
                .translate(SOURCE, "c", target, Mode::ContextDependent)
                .unwrap();
            assert!(
                same_meaning(&program, &translator.to_meta(&result, target).unwrap()),
                "{result}"
            );
        }
    }

    #[test]
    fn retains_unknown_imports_and_calls() {
        let program = Translator::new().to_meta(SOURCE, "c").unwrap();
        let settings = Settings {
            from: "c".into(),
            to: "sql".into(),
            target: "sql".into(),
            function_naming: None,
            variable_naming: None,
            mode: Mode::ContextDependent,
        };
        let mixed = program.clone().with(
            "imports",
            vec![
                "#include <stdio.h>".to_owned(),
                "#include <application.h>".to_owned(),
            ],
        );
        let call = program.clone().with(
            "main",
            Node::new("Block").with("statements", vec![Node::new("Call").with("name", "custom")]),
        );
        for other in [mixed, call] {
            assert_eq!(lower(other.clone(), &settings), other);
        }
        for options in [
            Settings {
                from: "swift".into(),
                ..settings.clone()
            },
            Settings {
                to: "go".into(),
                target: "go".into(),
                ..settings
            },
        ] {
            assert_eq!(lower(program.clone(), &options), program);
        }
    }
}
