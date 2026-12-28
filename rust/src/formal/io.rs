use std::collections::HashMap;
use std::sync::LazyLock;

use regex::Regex;

use super::emitter::{Emitter, Result};
use super::versions::split_version;
use crate::meta::callables::function_signature;
use crate::meta::io::OPERATIONS;
use crate::meta::{GrammarError, Node, Settings, rewrite, walk};

pub(crate) const MATLAB_LIBRARY: &str =
    "source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));";

pub(crate) fn supports(target: &str) -> bool {
    let (id, version) = split_version(target);
    (super::machine_io::supports(id)
        || matches!(
            id,
            "javascript"
                | "typescript"
                | "python"
                | "ruby"
                | "rust"
                | "lean"
                | "rocq"
                | "lua"
                | "go"
        ))
        && version != Some("es5")
}

fn supports_streams(id: &str) -> bool {
    id == "csharp" || has_linked_io(id)
}

// Readers and writers must recognize exactly the same qualified names.
pub(super) fn linked_io_name(kind: &str, id: &str) -> Option<String> {
    use super::languages::Convention;
    use super::names::spell_name;

    if kind == "ProcessArguments" {
        return linked_arguments(id).map(str::to_owned);
    }
    let operation = OPERATIONS.get(kind)?;
    if id == "nim" && matches!(kind, "ReadFile" | "WriteFile") {
        return Some(format!("ut{kind}"));
    }
    if operation.filesystem && id == "pascal" {
        return Some(format!("CommonLibrary.{kind}"));
    }
    let system =
        (kind.starts_with("Tcp") || kind.starts_with("Thread")) && supports_system_library(id);
    if (operation.stream || operation.filesystem || system) && supports_streams(id) {
        return Some(match id {
            "csharp" => {
                let class = match kind {
                    "ReadLine" | "ReadCharacter" => "StandardInput",
                    "ReadFileBytes" | "WriteFileBytes" => "FileBytes",
                    _ if system => "Network",
                    _ if operation.filesystem => "FileSystem",
                    _ => "FileText",
                };
                format!("global::UniversalTranslator.CommonLibrary.{class}.{kind}")
            }
            "vb" => format!("CommonLibrary.{kind}"),
            "scala" | "groovy" => format!(
                "CommonLibrary.{}",
                spell_name(&operation.name, Convention::Camel)
            ),
            _ => format!("ut{kind}"),
        });
    }
    (id == "php" && (operation.filesystem || matches!(kind, "ReadLine" | "ReadFile")))
        .then(|| format!("ut{kind}"))
}

pub(crate) fn has_linked_io(id: &str) -> bool {
    matches!(id, "go" | "kotlin" | "swift" | "vb" | "scala" | "groovy")
}

fn supports_linked_io(target: &str) -> bool {
    let (id, _) = split_version(target);
    has_linked_io(id) || id == "perl"
}

pub(crate) fn supports_character_input(target: &str) -> bool {
    let (id, _) = split_version(target);
    super::runtime_operations::supports("ReadCharacter", target)
        || id == "sql"
        || supports_streams(id)
        || super::machine_io::supports(id)
        || matches!(
            id,
            "bash"
                | "lean"
                | "matlab"
                | "ada"
                | "fortran"
                | "r"
                | "lua"
                | "d"
                | "nim"
                | "julia"
                | "dart"
                | "zig"
                | "pascal"
                | "javascript"
                | "typescript"
                | "python"
                | "rust"
                | "ruby"
                | "objc"
                | "c"
                | "cpp"
                | "java"
                | "php"
                | "perl"
        )
}

pub(crate) fn supports_standard_input(target: &str) -> bool {
    supports(target)
        || super::runtime_operations::supports("ReadLine", target)
        || target == "javascript@es5"
        || supports_linked_io(target)
        || matches!(
            split_version(target).0,
            "php"
                | "bash"
                | "matlab"
                | "gml"
                | "zig"
                | "c"
                | "objc"
                | "cpp"
                | "java"
                | "csharp"
                | "d"
                | "dart"
                | "nim"
                | "julia"
                | "fortran"
                | "pascal"
                | "ada"
                | "r"
        )
}

pub(crate) fn supports_text_files(target: &str) -> bool {
    let (id, _) = split_version(target);
    supports(target)
        || super::runtime_operations::supports("ReadFile", target)
        || target == "javascript@es5"
        || supports_streams(id)
        || matches!(
            id,
            "bash"
                | "objc"
                | "fortran"
                | "matlab"
                | "r"
                | "ada"
                | "pascal"
                | "c"
                | "cpp"
                | "d"
                | "nim"
                | "julia"
                | "dart"
                | "zig"
                | "php"
                | "perl"
                | "java"
        )
}

pub(crate) fn supports_file_append(target: &str) -> bool {
    let (id, _) = split_version(target);
    id == "fortran" || supports_streams(id) || supports_filesystem(target)
}

pub(crate) fn supports_filesystem(target: &str) -> bool {
    let (id, _) = split_version(target);
    super::machine_io::supports(id)
        || supports_streams(id)
        || matches!(
            id,
            "agda"
                | "rattle"
                | "bash"
                | "blood"
                | "kova"
                | "elixir"
                | "lean"
                | "crystal"
                | "rocq"
                | "matlab"
                | "gml"
                | "r"
                | "lua"
                | "ada"
                | "d"
                | "nim"
                | "julia"
                | "dart"
                | "zig"
                | "fortran"
                | "pascal"
                | "javascript"
                | "typescript"
                | "python"
                | "rust"
                | "ruby"
                | "objc"
                | "c"
                | "cpp"
                | "php"
                | "perl"
                | "java"
        )
}

pub(crate) fn supports_file_bytes(target: &str) -> bool {
    if supports_linked_io(target) || super::runtime_operations::supports("ReadFileBytes", target) {
        return true;
    }
    let (id, _) = split_version(target);
    super::machine_io::supports(id)
        || matches!(
            id,
            "javascript"
                | "typescript"
                | "python"
                | "rust"
                | "lua"
                | "ruby"
                | "java"
                | "php"
                | "bash"
                | "matlab"
                | "gml"
                | "zig"
                | "c"
                | "objc"
                | "cpp"
                | "csharp"
                | "nim"
                | "d"
                | "dart"
                | "julia"
                | "fortran"
                | "pascal"
                | "ada"
                | "r"
                | "lean"
                | "rocq"
        )
}

fn linked_arguments(id: &str) -> Option<&'static str> {
    match id {
        "pascal" => Some("CommonLibrary.ProcessArguments"),
        "swift" | "kotlin" => Some("utProcessArguments"),
        "scala" | "groovy" => Some("CommonLibrary.processArguments"),
        "vb" => Some("CommonLibrary.ProcessArguments"),
        "csharp" => Some("global::UniversalTranslator.CommonLibrary.CommandLine.ProcessArguments"),
        _ => None,
    }
}

pub(crate) fn supports_arguments(target: &str) -> bool {
    let (id, _) = split_version(target);
    linked_arguments(id).is_some()
        || super::runtime_operations::supports("ProcessArguments", target)
        || matches!(
            id,
            "bash"
                | "fortran"
                | "matlab"
                | "r"
                | "ada"
                | "objc"
                | "go"
                | "c"
                | "cpp"
                | "d"
                | "nim"
                | "julia"
                | "dart"
                | "zig"
                | "java"
                | "php"
                | "perl"
        )
        || supports(id)
}

pub(crate) fn supports_system_library(target: &str) -> bool {
    crate::meta::io::SYSTEM_TARGETS.contains_key(split_version(target).0)
}

pub(crate) fn library_arguments(id: &str, include_program: bool) -> bool {
    linked_arguments(id).is_some()
        || matches!(
            id,
            "bash"
                | "fortran"
                | "matlab"
                | "typescript"
                | "ruby"
                | "lua"
                | "r"
                | "lean"
                | "c"
                | "cpp"
                | "d"
                | "nim"
                | "julia"
                | "dart"
                | "zig"
                | "java"
                | "perl"
                | "php"
        )
        || (!include_program && matches!(id, "python" | "rust"))
}

fn imports_file_buffer(imports: &[String], language: &str) -> bool {
    static C: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"^#\s*include\s+"common_library\.h"$"#).expect("C library import")
    });
    static OBJC: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"^#\s*import\s+"CommonLibrary\.h"$"#).expect("Objective-C library import")
    });
    let pattern = match language {
        "c" => &C,
        "objc" => &OBJC,
        _ => return false,
    };
    imports.iter().any(|line| pattern.is_match(line))
}

const ZIG_LIBRARY: &str = "const common_library = @ import ( common_library.zig ) ;";
const ZIG_SETUP: &str = "common_library.setProcessArguments";
pub(crate) const BASH_LIBRARY: &str = r#"source "$(dirname "$0")/common_library.sh""#;

fn matches_entry(entry: &Node, setup: &str, single_vector: bool) -> bool {
    let parameters = entry.nodes("parameters");
    let valid = match parameters.as_slice() {
        [arg] if setup == ZIG_SETUP => arg
            .str("type")
            .is_some_and(|ty| ty.replace(' ', "") == "source:std.process.Init"),
        [arg] => single_vector && arg.str("type") == Some("array<text>"),
        [count, vector] => {
            !single_vector
                && setup != ZIG_SETUP
                && count.str("type") == Some("integer")
                && vector
                    .str("type")
                    .is_some_and(|ty| ty.replace(' ', "") == "source:char**")
        }
        _ => false,
    };
    let Some(call) = entry
        .node("body")
        .and_then(|body| body.nodes("statements").first().copied())
        .filter(|first| first.is("Evaluate"))
        .and_then(|first| first.node("expression"))
        .filter(|call| call.str("callee") == Some(setup))
    else {
        return false;
    };
    let values = call.nodes("arguments");
    valid
        && values.len() == parameters.len()
        && values
            .iter()
            .zip(parameters)
            .all(|(value, param)| param.str("name").is_some_and(|name| value.is_name(name)))
}

// Only consume the entry registration when the actual arguments are
// forwarded unmodified to the linked library and there is no second setter.
pub(super) fn raise_argument_calls(source: Node, language: &str) -> Node {
    let jvm = matches!(language, "java" | "kotlin" | "scala" | "groovy");
    let (setup, read) = if language == "zig" {
        if !source
            .nodes("items")
            .iter()
            .any(|item| item.is("Import") && item.str("text") == Some(ZIG_LIBRARY))
        {
            return source;
        }
        (ZIG_SETUP, "common_library.processArguments")
    } else if language == "dart" {
        if !source.nodes("items").iter().any(|item| {
            item.is("Import") && item.str("text") == Some(r#"import "common_library.dart""#)
        }) {
            return source;
        }
        ("utSetProcessArguments", "processArguments")
    } else if language == "kotlin" {
        ("utSetProcessArguments", "utProcessArguments")
    } else if jvm {
        (
            "CommonLibrary.setProcessArguments",
            "CommonLibrary.processArguments",
        )
    } else {
        let imports: Vec<_> = source
            .nodes("items")
            .into_iter()
            .filter(|item| item.is("Import"))
            .filter_map(|item| item.str("text").map(str::to_owned))
            .collect();
        if !imports_operation(&imports, language, "ut_set_process_arguments") {
            return source;
        }
        ("ut_set_process_arguments", "process_arguments")
    };
    let argument = |item: &Node| {
        if item.is("Call")
            && item.str("callee") == Some(read)
            && let [flag] = item.nodes("arguments").as_slice()
            && flag.is("Boolean")
        {
            return flag.flag("value");
        }
        None
    };
    // Groovy scripts have an implicit args binding before their first statement.
    let script = language == "groovy";
    let items = source.nodes("items");
    let first = items.iter().position(|node| {
        !matches!(
            node.kind.as_str(),
            "Function" | "Class" | "Import" | "Comment" | "Blank"
        )
    });
    let mut entries = usize::from(script);
    let mut valid = script && first.is_some_and(|index| {
        let item = items[index];
        item.is("Evaluate") && item.node("expression").is_some_and(|call| {
            call.str("callee") == Some(setup)
                && matches!(call.nodes("arguments").as_slice(), [receiver, args] if receiver.is_name("this") && args.is_name("args"))
        })
    });
    let mut shadowed = false;
    let mut registrations = 0;
    let mut reads = false;
    for item in items {
        walk(item, |node| {
            if jvm
                && node.is("Import")
                && node.str("text").is_some_and(|text| {
                    static BINDING: LazyLock<Regex> = LazyLock::new(|| {
                        Regex::new(
                            r"\b(?:CommonLibrary|utSetProcessArguments|utProcessArguments)\b|\.\*$",
                        )
                        .expect("argument binding import")
                    });
                    BINDING.is_match(text)
                })
            {
                shadowed = true;
            }
            if jvm
                && !node.is("Name")
                && (node.str("name") == Some("CommonLibrary")
                    || node.str("variable") == Some("CommonLibrary")
                    || node
                        .nodes("parameters")
                        .iter()
                        .any(|arg| arg.str("name") == Some("CommonLibrary")))
            {
                shadowed = true;
            }
            if node.is("Call") {
                if node.str("callee") == Some(setup) {
                    registrations += 1;
                }
                reads |= argument(node).is_some();
            } else if node.is("Function") {
                shadowed |= node
                    .str("name")
                    .is_some_and(|name| [setup, read].contains(&name));
                if node.str("name") == Some("main") {
                    entries += 1;
                    valid = matches_entry(node, setup, jvm || language == "dart");
                }
            }
        });
    }
    if entries != 1 || !valid || shadowed || registrations != 1 || !reads {
        return source;
    }
    let source = if let Some(index) = first.filter(|_| script) {
        let mut items = source.node_list("items");
        items.remove(index);
        source.with("items", items)
    } else {
        source
    };
    rewrite(source, |item| {
        if item.is("Function")
            && item.str("name") == Some("main")
            && let Some(mut body) = item.node("body").cloned()
        {
            let mut statements = body.node_list("statements");
            statements.remove(0);
            body.set("statements", statements);
            return item.with("body", body);
        }
        if let Some(include) = argument(&item) {
            return Node::new("ProcessArguments").with("includeProgram", include);
        }
        item
    })
}

// Match the spelling used by each language's common library. PHP needs
// prefixed names because its file functions are case insensitive.
pub(super) fn path_operation(language: &str, callee: &str) -> Option<(&'static str, usize)> {
    use super::languages::Convention;
    use super::names::spell_name;

    static PATHS: LazyLock<HashMap<String, (&str, usize)>> = LazyLock::new(|| {
        let mut paths = HashMap::new();
        for (kind, spec) in OPERATIONS.iter().filter(|(_, op)| op.filesystem) {
            let item = (kind.as_str(), spec.parameters.len());
            paths.insert(spell_name(&spec.name, Convention::Snake), item);
            paths.insert(spell_name(&spec.name, Convention::Camel), item);
            paths.insert(format!("ut{kind}"), item);
            paths.insert(format!("CommonLibrary.{kind}"), item);
            paths.insert(
                format!("Common_Library.{}", spell_name(&spec.name, Convention::Ada)),
                item,
            );
        }
        paths
    });
    let matches = match language {
        "ada" => callee.starts_with("Common_Library."),
        "pascal" => callee.starts_with("CommonLibrary."),
        "php" => callee.starts_with("ut"),
        "javascript" | "java" | "objc" => !callee.contains(['_', '.']) && !callee.starts_with("ut"),
        "bash" | "c" | "cpp" | "perl" | "lua" | "r" | "julia" | "fortran" | "matlab" => {
            callee.contains('_') && !callee.contains('.')
        }
        _ => false,
    };
    if matches {
        PATHS.get(callee).copied()
    } else {
        None
    }
}

pub(super) fn is_io_function(language: &str, name: &str) -> bool {
    path_operation(language, name).is_some()
        || system_function(name)
        || matches!(
            name,
            "read_file"
                | "process_arguments"
                | "read_file_lines"
                | "write_file"
                | "append_file"
                | "read_character"
                | "read_line"
                | "read_file_bytes"
                | "write_file_bytes"
        )
}

fn system_function(callee: &str) -> bool {
    OPERATIONS.iter().any(|(kind, spec)| {
        (kind.starts_with("Thread") || kind.starts_with("Tcp"))
            && spec.name.replace('-', "_") == callee
    })
}

fn system_camel(callee: &str) -> bool {
    OPERATIONS.keys().any(|kind| {
        (kind.starts_with("Thread") || kind.starts_with("Tcp"))
            && format!("{}{}", kind[..1].to_lowercase(), &kind[1..]) == callee
    })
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
        Regex::new(r"^use\s+common_library::(?:\{([^}]*)\}|([a-z][\w]*)\s*;?$)")
            .expect("Rust library import")
    });
    static PHP: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"^require_once\s+(?:__DIR__\s*\.\s*['"]/common_library\.php['"]|['"]common_library\.php['"]);?$"#)
            .expect("PHP library import")
    });
    static CPP: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"^#\s*include\s+"common_library\.hpp"$"#).expect("C++ library import")
    });
    let bindings = match language {
        "matlab" => {
            return is_io_function(language, callee)
                && imports.iter().any(|line| line == MATLAB_LIBRARY);
        }
        "bash" => {
            return (path_operation(language, callee).is_some()
                || system_function(callee)
                || matches!(callee, "read_line" | "read_file_bytes" | "write_file_bytes")
                || matches!(
                    callee,
                    "append_file"
                        | "read_character"
                        | "read_file"
                        | "write_file"
                        | "read_file_lines"
                        | "process_arguments"
                ))
                && imports.iter().any(|line| line == BASH_LIBRARY);
        }
        "c" => {
            return (path_operation(language, callee).is_some()
                || matches!(
                    callee,
                    "ut_set_process_arguments"
                        | "read_character"
                        | "read_file"
                        | "read_file_lines"
                        | "write_file"
                        | "append_file"
                        | "read_line"
                        | "read_file_bytes"
                        | "write_file_bytes"
                ))
                && imports_file_buffer(imports, language);
        }
        "objc" => {
            return (path_operation(language, callee).is_some()
                || matches!(
                    callee,
                    "ut_set_process_arguments"
                        | "readCharacter"
                        | "appendFile"
                        | "readLine"
                        | "readFileBytes"
                        | "writeFileBytes"
                        | "readFile"
                        | "readFileLines"
                        | "writeFile"
                ))
                && imports_file_buffer(imports, language);
        }
        "perl" => {
            return (path_operation(language, callee).is_some()
                || system_function(callee)
                || matches!(
                    callee,
                    "process_arguments"
                        | "read_character"
                        | "read_file"
                        | "read_file_lines"
                        | "write_file"
                        | "append_file"
                        | "read_line"
                        | "read_file_bytes"
                        | "write_file_bytes"
                ))
                && imports.iter().any(|line| {
                    static PERL: LazyLock<Regex> = LazyLock::new(|| {
                        Regex::new(r#"^require\s+["'](?:\./)?common_library\.pl["'];?$"#)
                            .expect("Perl library import")
                    });
                    PERL.is_match(line)
                });
        }
        "javascript" | "typescript" => &*ECMASCRIPT,
        "python" => &*PYTHON,
        "rust" | "rattle" => &*RUST,
        "php" => {
            return (system_camel(callee)
                || path_operation(language, callee).is_some()
                || matches!(
                    callee,
                    "processArguments"
                        | "readFileBytes"
                        | "writeFileBytes"
                        | "readCharacter"
                        | "utReadLine"
                        | "utReadFile"
                        | "readFileLines"
                        | "writeFile"
                        | "appendFile"
                ))
                && imports.iter().any(|line| PHP.is_match(line));
        }
        "ada" => {
            return (path_operation(language, callee).is_some()
                || system_function(&callee.to_lowercase())
                || matches!(
                    callee,
                    "Read_File_Bytes"
                        | "Write_File_Bytes"
                        | "Common_Library.Read_File"
                        | "Common_Library.Read_File_Lines"
                        | "Common_Library.Write_File"
                        | "Common_Library.Append_File"
                ))
                && imports
                    .iter()
                    .any(|line| line.eq_ignore_ascii_case("with common_library"));
        }
        "fortran" => {
            return (path_operation(language, callee).is_some()
                || system_function(callee)
                || matches!(
                    callee,
                    "read_character"
                        | "append_file"
                        | "read_file_bytes"
                        | "write_file_bytes"
                        | "read_line"
                        | "read_file"
                        | "write_file"
                        | "read_file_lines"
                        | "process_arguments"
                ))
                && imports
                    .iter()
                    .any(|line| line.eq_ignore_ascii_case("use common_library"));
        }
        "pascal" => {
            return (path_operation(language, callee).is_some()
                || ((callee.starts_with("Thread") || callee.starts_with("Tcp"))
                    && OPERATIONS.contains_key(callee))
                || matches!(
                    callee,
                    "CommonLibrary.ProcessArguments"
                        | "ReadCharacter"
                        | "ReadLine"
                        | "ReadFile"
                        | "ReadFileLines"
                        | "WriteFile"
                        | "AppendFile"
                        | "ReadFileBytes"
                        | "WriteFileBytes"
                ))
                && imports
                    .iter()
                    .any(|line| line.eq_ignore_ascii_case("uses CommonLibrary"));
        }
        "cpp" => {
            return (path_operation(language, callee).is_some()
                || matches!(
                    callee,
                    "ut_set_process_arguments"
                        | "read_character"
                        | "read_file"
                        | "read_file_lines"
                        | "write_file"
                        | "append_file"
                        | "read_file_bytes"
                        | "read_wide_file_bytes"
                        | "write_file_bytes"
                        | "read_line"
                ))
                && imports.iter().any(|line| CPP.is_match(line));
        }
        "d" | "nim" | "dart" | "zig" => {
            use super::languages::Convention;
            use super::names::spell_name;
            let (binding, callee) = match language {
                "dart" => (r#"import "common_library.dart""#, callee),
                "zig" => {
                    let Some(name) = callee.strip_prefix("common_library.") else {
                        return false;
                    };
                    (ZIG_LIBRARY, name)
                }
                _ => ("import common_library", callee),
            };
            return imports.iter().any(|line| line == binding)
                && (((language != "zig" && callee == "processArguments") || system_camel(callee))
                    || OPERATIONS.iter().any(|(kind, spec)| {
                        (spec.stream || spec.filesystem)
                            && linked_io_name(kind, language)
                                .unwrap_or_else(|| spell_name(&spec.name, Convention::Camel))
                                == callee
                    }));
        }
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
        let Some(captures) = bindings.captures(line) else {
            return false;
        };
        captures
            .get(1)
            .or_else(|| captures.get(2))
            .is_some_and(|members| {
                members
                    .as_str()
                    .split(',')
                    .any(|item| item.trim() == callee)
            })
    })
}

pub(crate) fn recognize(
    current: &Node,
    imports: &[String],
    language: &str,
    operation: &str,
    call_loaded_library: bool,
) -> Option<Node> {
    let (language, _) = split_version(language);
    let callee = current.str("callee")?;
    if callee.starts_with("ut_")
        && (imports_file_buffer(imports, language)
            || (language == "objc"
                && imports
                    .iter()
                    .any(|line| line == r#"#import "common_library.h""#)))
    {
        let args = current.node_list("arguments");
        match (callee, args.as_slice()) {
            ("ut_file_length", [array]) => {
                return Some(Node::new("Length").with("array", array.clone()));
            }
            ("ut_empty_bytes", []) => {
                return Some(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
            }
            ("ut_write_array", [_, array]) if array.is("Name") || array.is("ArrayLiteral") => {
                return Some(
                    Node::new("WriteFileBytes")
                        .with("arguments", args)
                        .with("sourceMember", callee),
                );
            }
            _ => {}
        }
    }
    let operation = if matches!(language, "go" | "kotlin" | "swift" | "nim") {
        operation.strip_prefix("ut-").unwrap_or(operation)
    } else if language == "cpp" && callee == "read_wide_file_bytes" {
        "read-file-bytes"
    } else if language == "php" && path_operation(language, callee).is_some() {
        operation.strip_prefix("ut-")?
    } else if language == "php" && callee == "utReadLine" {
        "read-line"
    } else if language == "php" && callee == "utReadFile" {
        "read-file"
    } else {
        operation
    };
    let spec = OPERATIONS.iter().find(|(_, spec)| spec.name == operation);
    // JVM and Dart reads require a verified launch registration above.
    let arguments_call = !matches!(language, "kotlin" | "scala" | "groovy" | "dart" | "zig")
        && (library_arguments(language, false) || language == "rocq")
        && operation == "process-arguments";
    let imported = match (language, call_loaded_library) {
        ("c" | "objc" | "cpp", _)
            if spec
                .is_some_and(|(kind, _)| kind.starts_with("Tcp") || kind.starts_with("Thread")) =>
        {
            use super::{languages::Convention, names::spell_name};
            let (header, style) = if language == "objc" {
                (r#"#import "common_library_system.h""#, Convention::Camel)
            } else {
                (r#"#include "common_library_system.h""#, Convention::Snake)
            };
            imports.iter().any(|line| line == header) && callee == spell_name(operation, style)
        }
        ("javascript", true) => {
            callee
                .strip_prefix("utCommon.")
                .is_some_and(|name| system_camel(name) || path_operation(language, name).is_some())
                || matches!(
                    callee.strip_prefix("utCommon."),
                    Some(
                        "readCharacter"
                            | "readLine"
                            | "readFile"
                            | "readFileLines"
                            | "writeFile"
                            | "appendFile"
                            | "readFileBytes"
                            | "writeFileBytes"
                    )
                )
        }
        (id, _) if supports_streams(id) => {
            static BINDING: LazyLock<Regex> =
                LazyLock::new(|| Regex::new(r"\bCommonLibrary\b").expect("linked library binding"));
            (!matches!(id, "vb" | "scala" | "groovy")
                || !imports.iter().any(|line| BINDING.is_match(line)))
                && if arguments_call {
                    linked_arguments(id) == Some(callee)
                } else {
                    spec.is_some_and(|(kind, _)| {
                        linked_io_name(kind, id).as_deref() == Some(callee)
                    })
                }
        }
        ("lua", true) => callee
            .strip_prefix("common_library.")
            .is_some_and(|name| is_io_function(language, name)),
        ("r" | "julia", true) => is_io_function(language, callee),
        _ => imports_operation(imports, language, callee),
    };
    if (spec.is_none() && !arguments_call)
        || !crate::meta::ontology::common_library_member(operation)
        || !imported
    {
        return None;
    }
    let arguments = current.node_list("arguments");
    if let Some((kind, _)) = spec.filter(|(_, spec)| spec.parameters.len() == arguments.len()) {
        let arguments = if matches!(language, "php" | "bash")
            && kind == "ThreadStart"
            && arguments[0].is("Text")
        {
            vec![Node::new("FunctionReference").with("name", arguments[0].str("value")?)]
        } else {
            arguments
        };
        return Some(
            Node::new(kind)
                .with("arguments", arguments)
                .with("sourceMember", callee),
        );
    }
    if arguments_call && let [value] = arguments.as_slice() {
        let include = if value.is("Boolean") {
            value.flag("value")?
        } else if matches!(language, "bash" | "perl")
            && (value.is_number(0.0) || value.is_number(1.0))
        {
            value.is_number(1.0)
        } else if language == "perl" {
            crate::meta::truth::predicate_bit(value)?
        } else {
            return None;
        };
        return Some(
            Node::new("ProcessArguments")
                .with("includeProgram", include)
                .with("sourceMember", callee),
        );
    }
    None
}

pub(crate) fn write(e: &mut Emitter, expression: &Node) -> Result<String> {
    if e.runtime_operations
        .iter()
        .any(|(kind, _)| expression.is(kind))
    {
        return super::runtime_operations::write(e, expression);
    }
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
    if e.syntax.id == "gml" {
        return super::runtime_operations::write(e, expression);
    }
    if let Some(writer) = expression.str("heapWriter") {
        return Ok(format!(
            "{writer}({}, {})",
            e.expression(arguments[0])?,
            e.expression(arguments[1])?
        ));
    }
    if expression.flag("localArray") == Some(true) && expression.is("WriteFileBytes") {
        return Ok(format!(
            "ut_write_array({}, ({}))",
            e.expression(arguments[0])?,
            e.array_call_argument(arguments[1])?
        ));
    }
    let values = arguments
        .into_iter()
        .enumerate()
        .map(|(index, value)| {
            if expression.is("ThreadStart") {
                if value.is("FunctionReference")
                    && value.str("type").and_then(function_signature).is_some_and(
                        |(parameters, result)| parameters.is_empty() && result == "integer",
                    )
                {
                    return if e.id() == "java" {
                        let result = e.type_name("integer");
                        let worker = if result == "long" { "UtWideWorker" } else { "UtWorker" };
                        let name = value.str("name").unwrap_or_default();
                        Ok(format!("new {worker}() {{ public {result} invoke() {{ return Main.{name}(); }} }}"))
                    } else if e.id() == "rust" {
                        Ok(value.str("name").unwrap_or_default().to_owned())
                    } else {
                        e.expression(value)
                    };
                }
                return Err(GrammarError::new(
                    "thread-start requires a named zero-argument integer function",
                ));
            }
            if e.id() == "zig" && index == 1 && expression.is("WriteFileBytes") {
                return e.dialect.call_argument(e, value);
            }
            let written = e.expression_in(value, 9.0)?;
            Ok(
                if e.id() == "rust"
                    && !value.is("Text")
                    && spec
                        .borrows
                        .as_ref()
                        .is_none_or(|borrows| borrows.contains(&index))
                {
                    format!("&{written}")
                } else {
                    written
                },
            )
        })
        .collect::<Result<Vec<_>>>()?;
    let callee = match (
        expression.kind.as_str(),
        e.id(),
        e.syntax.types.map(|t| t.integer),
    ) {
        ("ThreadJoin", "java", Some("long")) => "CommonLibrary.threadJoinWide",
        ("ReadFileBytes", "java", Some("long")) => "CommonLibrary.readWideFileBytes",
        ("ReadFileBytes", "cpp", Some("std::int64_t")) => "read_wide_file_bytes",
        _ => callee,
    };
    Ok(format!("{callee}({})", values.join(", ")))
}

type Borrows = HashMap<String, Vec<usize>>;

fn is_socket(parameter: &Node) -> bool {
    matches!(parameter.str("type"), Some("tcp-listener" | "tcp-stream"))
}

fn borrowed_arguments<'a>(expression: &Node, functions: &'a Borrows) -> &'a [usize] {
    let indices = if expression.is("Call") {
        expression
            .str("callee")
            .and_then(|callee| functions.get(callee))
    } else {
        OPERATIONS
            .get(&expression.kind)
            .and_then(|op| op.borrows.as_ref())
    };
    indices.map_or(&[], Vec::as_slice)
}

fn name_uses(body: &Node, borrows: &Borrows) -> HashMap<String, isize> {
    let mut uses = HashMap::new();
    walk(body, |expression| {
        if expression.is("Name")
            && let Some(name) = expression.str("name")
        {
            *uses.entry(name.to_owned()).or_default() += 1;
        }
        let positions = borrowed_arguments(expression, borrows);
        if !positions.is_empty() {
            let arguments = expression.nodes("arguments");
            for index in positions {
                if let Some(argument) = arguments.get(*index)
                    && argument.is("Name")
                    && let Some(name) = argument.str("name")
                {
                    *uses.entry(name.to_owned()).or_default() -= 1;
                }
            }
        }
    });
    uses
}

// Keep a socket in the caller when a helper only borrows it. A parameter
// returned, stored or consumed by a helper remains an owned Rust value.
fn socket_borrows(functions: &[&Node]) -> Borrows {
    let mut borrows: Borrows = functions
        .iter()
        .filter_map(|item| {
            let positions = item
                .nodes("parameters")
                .into_iter()
                .enumerate()
                .filter_map(|(index, parameter)| is_socket(parameter).then_some(index))
                .collect();
            Some((item.str("name")?.to_owned(), positions))
        })
        .collect();
    let mut changed = true;
    while changed {
        changed = false;
        for item in functions {
            let (Some(name), Some(body)) = (item.str("name"), item.node("body")) else {
                continue;
            };
            if borrows.get(name).is_none_or(Vec::is_empty) {
                continue;
            }
            let uses = name_uses(body, &borrows);
            let parameters = item.nodes("parameters");
            let positions = borrows
                .get_mut(name)
                .expect("function has borrow positions");
            let before = positions.len();
            positions.retain(|index| {
                parameters[*index]
                    .str("name")
                    .and_then(|name| uses.get(name))
                    .copied()
                    .unwrap_or(0)
                    == 0
            });
            changed |= positions.len() != before;
        }
    }
    borrows
}

pub(super) fn lower_socket_parameters(program: Node, settings: &Settings) -> Node {
    if !matches!(split_version(&settings.to).0, "rust" | "rattle") {
        return program;
    }
    let functions: Vec<_> = program
        .nodes("functions")
        .into_iter()
        .filter(|item| item.is("Function"))
        .collect();
    if !functions
        .iter()
        .any(|item| item.nodes("parameters").into_iter().any(is_socket))
    {
        return program;
    }
    let borrows = socket_borrows(&functions);
    rewrite(program, |mut item| {
        if item.is("Function")
            && let Some(positions) = item.str("name").and_then(|name| borrows.get(name))
            && !positions.is_empty()
        {
            let parameters: Vec<_> = item
                .node_list("parameters")
                .into_iter()
                .enumerate()
                .map(|(index, parameter)| {
                    if positions.contains(&index)
                        && let Some(kind) =
                            parameter.str("type").and_then(crate::meta::io::rust_type)
                    {
                        return parameter.with("type", format!("source:&{kind}"));
                    }
                    parameter
                })
                .collect();
            item.set("parameters", parameters);
        }
        if item.is("Call") {
            let positions = borrowed_arguments(&item, &borrows);
            if !positions.is_empty() {
                let arguments: Vec<_> = item
                    .node_list("arguments")
                    .into_iter()
                    .enumerate()
                    .map(|(index, argument)| {
                        if positions.contains(&index) {
                            Node::new("RustBorrow").with("operand", argument)
                        } else {
                            argument
                        }
                    })
                    .collect();
                item.set("arguments", arguments);
            }
        }
        item
    })
}
