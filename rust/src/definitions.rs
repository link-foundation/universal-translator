//! Carry the ownership of a use to a separate typed declaration or a
//! machine data definition. The JS twin is js/src/translation/definitions.js.

use std::collections::{BTreeSet, HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;

use crate::custom_rules::js_regex;
use crate::formal::languages::{Syntax, language_syntax};
use crate::formal::versions::split_version;
use crate::layout::{Kind, Marks, layout_tokens};
use crate::partial::PartialTranslation;

type Links = HashMap<usize, Vec<usize>>;

fn declarations(id: &str) -> Option<&'static Regex> {
    static COLON: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"(?i)^(?:var\s+)?([\w, ]+)\s*:\s*[^;:=]+;$").unwrap());
    static FORTRAN: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"(?i)^(?:integer|real|logical|character|type)\b[^:]*::\s*([\w, ]+)$").unwrap()
    });
    static DIM: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"(?i)^Dim\s+([\w, ]+)\s+As\s+\w+$").unwrap());
    static VAR: LazyLock<Regex> = LazyLock::new(|| js_regex(r"^var\s+([\w, ]+)\s+\w+$").unwrap());
    static LET: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^let\s+(?:mut\s+)?(\w+)\s*:\s*\w+;$").unwrap());
    static TYPED: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"(?i)^(?:unsigned\s+)?(?:int|long|short|double|float|bool|boolean|char|string|int\d+_t)(?:\[\])?\s+([\w, ]+);$").unwrap()
    });
    Some(match id {
        "ada" | "pascal" => &COLON,
        "fortran" => &FORTRAN,
        "basic" | "vb" => &DIM,
        "go" => &VAR,
        "rust" | "typescript" => &LET,
        "c" | "cpp" | "java" | "csharp" | "d" | "objc" => &TYPED,
        _ => return None,
    })
}

fn binding_line(
    row: usize,
    lines: &[&str],
    last_loop: Option<usize>,
    links: &Links,
    id: &str,
) -> usize {
    static ELEMENT: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^\s*\w+\s*:=\s*\w+\[\w+\];\s*$").unwrap());
    // The Pascal indexed loop and its element become a single foreach.
    if id == "pascal"
        && !links.contains_key(&row)
        && let Some(header) = last_loop
        && row == header + 2
        && lines[header + 1].trim().eq_ignore_ascii_case("begin")
        && ELEMENT.is_match(lines[row])
    {
        return header;
    }
    row
}

fn local_definitions(
    lines: &[&str],
    syntax: &Syntax,
    declaration: &Regex,
    links: &Links,
    mut connect: impl FnMut(usize, usize),
    replaced: &mut HashSet<usize>,
) {
    let mut names = HashMap::new();
    for (row, line) in lines.iter().enumerate() {
        if let Some(fields) = declaration.captures(line.trim()) {
            names.insert(row, fields[1].to_lowercase());
        }
    }
    if names.is_empty() {
        return;
    }
    // Comments and string literals mentioning a binding do not use it.
    let chars: Vec<_> = lines.join("\n").chars().collect();
    let mut pending = HashMap::new();
    let mut previous = None;
    let mut last_loop = None;
    for token in layout_tokens(&chars, &Marks::of(syntax)) {
        if token.kind != Kind::Word {
            continue;
        }
        let row = token.line;
        let key = token.key.as_str();
        if previous != Some(row) {
            previous = Some(row);
            if matches!(key, "wfunction" | "wprocedure" | "wsubroutine") {
                pending.clear();
            }
            if let Some(list) = names.get(&row) {
                for name in list.split(',') {
                    pending.insert(format!("w{}", name.trim().replace('_', "")), row);
                }
            }
            if key == "wfor" {
                last_loop = Some(row);
            }
        }
        if names.contains_key(&row) {
            continue;
        }
        let Some(definition) = pending.remove(key) else {
            continue;
        };
        let owner = binding_line(row, lines, last_loop, links, syntax.id);
        if let Some(&peer) = links.get(&owner).and_then(|peers| peers.first()) {
            replaced.insert(definition);
            connect(definition, peer);
            if owner != row {
                connect(row, peer);
            }
        }
    }
}

fn text_definitions(
    lines: &[&str],
    wat: bool,
    links: &Links,
    mut connect: impl FnMut(usize, usize),
) {
    static DATA: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^\s*\(data \(i32\.const (\d+)\)").unwrap());
    static LABEL: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"^\s*@?(text[_.]\d+)(?::\s*(?:db|\.asciz)\b|\s*=\s*private\b)").unwrap()
    });
    static ADDRESS: LazyLock<Regex> = LazyLock::new(|| js_regex(r"^\s*i32\.const (\d+)$").unwrap());
    static REFERENCE: LazyLock<Regex> = LazyLock::new(|| js_regex(r"\b(text[_.]\d+)\b").unwrap());
    static CALL: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"^\s*call \$(?:ut\.)?(?:print_text|print_error_text|text_value)$").unwrap()
    });

    let label = if wat { &DATA } else { &LABEL };
    let mut labels = HashMap::new();
    for (row, line) in lines.iter().enumerate() {
        if let Some(fields) = label.captures(line) {
            labels.insert(fields.get(1).unwrap().as_str(), row);
        }
    }
    if labels.is_empty() {
        return;
    }
    for (&row, peers) in links {
        let Some(&line) = lines.get(row) else {
            continue;
        };
        let reference = if wat {
            // The same integer can also be a length or a numeric literal.
            if !lines.get(row + 2).is_some_and(|call| CALL.is_match(call)) {
                continue;
            }
            ADDRESS.captures(line)
        } else {
            if !line.starts_with(char::is_whitespace)
                || line.trim_start().starts_with([';', '#', '/'])
            {
                continue;
            }
            REFERENCE.captures(line)
        };
        if let Some(fields) = reference
            && let Some(&definition) = labels.get(&fields[1])
            && definition != row
        {
            for &peer in peers {
                connect(definition, peer);
            }
        }
    }
}

/// Add links in either direction after semantic and lexical ownership have
/// been merged, before constructing finer regions from those line pairs.
pub(crate) fn link(result: &mut PartialTranslation, source: &str, from: &str, to: &str) {
    let ids = [split_version(from).0, split_version(to).0];
    if ids[0] == ids[1] {
        return;
    }
    let mut extra = BTreeSet::new();
    let mut replaced = [HashSet::new(), HashSet::new()];
    for (side, id) in ids.into_iter().enumerate() {
        let data = matches!(id, "nasm" | "gas" | "arm64" | "llvm" | "wat");
        let declaration = declarations(id);
        if !data && declaration.is_none() {
            continue;
        }
        let mut links = Links::new();
        for &(a, b) in &result.line_map {
            let (row, peer) = if side == 0 { (a, b) } else { (b, a) };
            links.entry(row).or_default().push(peer);
        }
        let connect = |row, peer| {
            extra.insert(if side == 0 { (row, peer) } else { (peer, row) });
        };
        let text = if side == 0 { source } else { &result.text };
        let lines: Vec<_> = text.lines().collect();
        if data {
            text_definitions(&lines, id == "wat", &links, connect);
        } else if let Some(pattern) = declaration
            && let Ok(syntax) = language_syntax(if side == 0 { from } else { to })
        {
            local_definitions(
                &lines,
                &syntax,
                pattern,
                &links,
                connect,
                &mut replaced[side],
            );
        }
    }
    if !extra.is_empty() {
        extra.extend(
            result
                .line_map
                .iter()
                .copied()
                .filter(|(a, b)| !replaced[0].contains(a) && !replaced[1].contains(b)),
        );
        result.line_map = extra.into_iter().collect();
    }
}
