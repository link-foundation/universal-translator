use std::sync::LazyLock;

use regex::Regex;

use super::emitter::{Emitter, Result};
use super::versions::split_version;
use crate::meta::io::OPERATIONS;
use crate::meta::{GrammarError, Node};

pub(crate) fn supports(target: &str) -> bool {
    let (id, version) = split_version(target);
    (super::machine_io::supports(id)
        || matches!(
            id,
            "javascript" | "typescript" | "python" | "ruby" | "rust" | "lean" | "rocq"
        ))
        && !matches!(version, Some("es5" | "2"))
}

pub(crate) fn supports_arguments(target: &str) -> bool {
    supports(split_version(target).0) || split_version(target).0 == "objc"
}

pub(crate) fn library_arguments(id: &str, include_program: bool) -> bool {
    matches!(id, "typescript" | "ruby" | "lean")
        || (!include_program && matches!(id, "python" | "rust"))
}

fn imports_operation(imports: &[String], language: &str, callee: &str) -> bool {
    static ECMASCRIPT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"^import\s*\{([^}]*)\}\s*from\s*['"][^'"]*/common-library\.(?:mjs|ts)['"]"#)
            .expect("JavaScript library import")
    });
    static PYTHON: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^from\s+common_library\s+import\s+(.+)").expect("Python library import")
    });
    static RUST: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^use\s+common_library::\{([^}]*)\}").expect("Rust library import")
    });
    let bindings = match language {
        "javascript" | "typescript" => &*ECMASCRIPT,
        "python" => &*PYTHON,
        "rust" => &*RUST,
        "lean" => {
            return callee.starts_with("CommonLibrary.")
                && imports.iter().any(|line| line == "import CommonLibrary");
        }
        "rocq" => {
            return callee.starts_with("HostIO.")
                && imports.iter().any(|line| line == "Load common_library_io.");
        }
        "ruby" => {
            return !callee.contains('.')
                && imports.iter().any(|line| {
                    line.starts_with("require_relative \"common_library\"")
                        || line.starts_with("require_relative 'common_library'")
                });
        }
        _ => return false,
    };
    imports.iter().any(|line| {
        bindings
            .captures(line)
            .is_some_and(|captures| captures[1].split(',').any(|item| item.trim() == callee))
    })
}

pub(crate) fn recognize(
    current: &Node,
    imports: &[String],
    language: &str,
    operation: &str,
) -> Option<Node> {
    let spec = OPERATIONS.iter().find(|(_, spec)| spec.name == operation);
    let callee = current.str("callee")?;
    let arguments_call = (library_arguments(language, false) || language == "rocq")
        && operation == "process-arguments";
    if (spec.is_none() && !arguments_call)
        || !crate::meta::ontology::common_library_member(operation)
        || !imports_operation(imports, language, callee)
    {
        return None;
    }
    let arguments = current.node_list("arguments");
    if let Some((kind, _)) = spec.filter(|(_, spec)| spec.parameters.len() == arguments.len()) {
        return Some(
            Node::new(kind)
                .with("arguments", arguments)
                .with("sourceMember", callee),
        );
    }
    if arguments_call
        && let [value] = arguments.as_slice()
        && value.is("Boolean")
    {
        return Some(
            Node::new("ProcessArguments")
                .with("includeProgram", value.flag("value")?)
                .with("sourceMember", callee),
        );
    }
    None
}

pub(crate) fn write(e: &mut Emitter, expression: &Node) -> Result<String> {
    let spec = &OPERATIONS[&expression.kind];
    let arguments = expression.nodes("arguments");
    let Some(callee) = expression
        .str("callee")
        .filter(|_| arguments.len() == spec.parameters.len())
    else {
        return Err(GrammarError::new(format!(
            "Invalid or unsupported {} expression",
            spec.name
        )));
    };
    let values = arguments
        .into_iter()
        .map(|value| {
            let written = e.expression_in(value, 9.0)?;
            Ok(if e.id() == "rust" && !value.is("Text") {
                format!("&{written}")
            } else {
                written
            })
        })
        .collect::<Result<Vec<_>>>()?;
    Ok(format!("{callee}({})", values.join(", ")))
}
