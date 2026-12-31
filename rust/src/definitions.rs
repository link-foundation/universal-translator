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
type Bindings = HashMap<usize, HashMap<String, usize>>;

fn declarations(id: &str) -> Option<&'static Regex> {
    static COLON: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"(?i)^(?:var\s+)?([\w, ]+)\s*:\s*[^;:=]+;$").unwrap());
    static FORTRAN: LazyLock<Regex> = LazyLock::new(|| {
        // An allocatable array can have dimension(:) before the separator.
        js_regex(r"(?i)^(?:integer|real|logical|character|type)\b.*::\s*([\w, ]+)$").unwrap()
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
    static INDEX: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"(?i)^\s*(?:for|do)\s+(\w+)\b").unwrap());
    static PASCAL: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^\s*\w+\s*:=\s*\w+\[(\w+)\];\s*$").unwrap());
    static ADA: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"(?i)^\s*\w+\s*:=\s*(?:Ut_Input_\w+\s*\()?\w+\s*\((\w+)\)\)?;\s*$").unwrap()
    });
    static FORTRAN: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^\s*\w+\s*=\s*\w+\s*\((\w+)\s*\+\s*1\)\s*$").unwrap());
    // An indexed loop and its first element binding can become one foreach.
    let element = match id {
        "pascal" => &PASCAL,
        "ada" => &ADA,
        "fortran" => &FORTRAN,
        _ => return row,
    };
    if let Some(header) = last_loop
        && !links.contains_key(&row)
        && (row == header + 1
            || (id == "pascal"
                && row == header + 2
                && lines[header + 1].trim().eq_ignore_ascii_case("begin")))
        && let Some(index) = INDEX.captures(lines[header])
        && let Some(used) = element.captures(lines[row])
        && used[1].eq_ignore_ascii_case(&index[1])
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
    bindings: &mut Bindings,
) {
    // The layout key ignores underscores, but My_Value and MyValue can
    // identify distinct bindings even in a case-insensitive language.
    let binding_name = |name: &str| {
        if syntax.case_insensitive {
            name.to_lowercase()
        } else {
            name.to_owned()
        }
    };
    let mut names = HashMap::new();
    for (row, line) in lines.iter().enumerate() {
        let code = line
            .split_once(syntax.line_comment)
            .map_or(*line, |(code, _)| code);
        if let Some(fields) = declaration.captures(code.trim()) {
            names.insert(row, fields[1].to_owned());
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
    let keyword = if syntax.id == "fortran" {
        "wdo"
    } else {
        "wfor"
    };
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
                    pending.insert(binding_name(name.trim()), row);
                }
            }
            if key == keyword {
                last_loop = Some(row);
            }
        }
        if names.contains_key(&row) || pending.is_empty() {
            continue;
        }
        let spelling: String = chars[token.start..token.end].iter().collect();
        let Some(definition) = pending.remove(&binding_name(&spelling)) else {
            continue;
        };
        let owner = binding_line(row, lines, last_loop, links, syntax.id);
        if let Some(&peer) = links.get(&owner).and_then(|peers| peers.first()) {
            bindings
                .entry(owner)
                .or_default()
                .insert(key.to_owned(), definition);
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

fn machine_patterns(id: &str) -> Option<&'static (Regex, Regex)> {
    fn patterns(declaration: &str, usage: &str) -> (Regex, Regex) {
        (js_regex(declaration).unwrap(), js_regex(usage).unwrap())
    }
    const OFFSET: &str = r"^\.set (\w+\.(\w+)), -?\d+$";
    static NASM: LazyLock<(Regex, Regex)> = LazyLock::new(|| {
        patterns(
            r"^%define %\$(\w+) qword \[rbp - \d+\]$",
            r"^(?:mov|push) %\$(\w+)(?:, \w+)?$",
        )
    });
    static GAS: LazyLock<(Regex, Regex)> =
        LazyLock::new(|| patterns(OFFSET, r"^(?:movq %\w+, |pushq )(\w+\.\w+)\(%rbp\)$"));
    static ARM: LazyLock<(Regex, Regex)> =
        LazyLock::new(|| patterns(OFFSET, r"^(?:str|ldr) x\d+, \[x29, #(\w+\.\w+)\]$"));
    static JVM: LazyLock<(Regex, Regex)> =
        LazyLock::new(|| patterns(r"^\.var (\d+) is (\w+)\b", r"^[ailfd](?:store|load) (\d+)$"));
    static CIL: LazyLock<(Regex, Regex)> =
        LazyLock::new(|| patterns(r"^\.locals init \((.+)\)$", r"^(?:st|ld)loc (\d+)$"));
    static LLVM: LazyLock<(Regex, Regex)> = LazyLock::new(|| {
        patterns(
            r"^%(\w+)\.addr = alloca ",
            r"^(?:store |%\S+ = load ).*, ptr %(\w+)\.addr$",
        )
    });
    static WAT: LazyLock<(Regex, Regex)> =
        LazyLock::new(|| patterns(r"^\(local \$(\w+) ", r"^local\.(?:get|set|tee) \$(\w+)$"));
    Some(match id {
        "nasm" => &NASM,
        "gas" => &GAS,
        "arm64" => &ARM,
        "jvm" => &JVM,
        "cil" => &CIL,
        "llvm" => &LLVM,
        "wat" => &WAT,
        _ => return None,
    })
}

// Machine locals may share one declaration and use numbered slots.
// Never carry those slots from one routine into another.
fn machine_locals(
    lines: &[&str],
    id: &str,
    patterns: &(Regex, Regex),
    links: &Links,
    mut connect: impl FnMut(usize, usize),
    other: &str,
) {
    static HEADER: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^(?:\.method |define |\(func |%push |\.type )").unwrap());
    static BINDING: LazyLock<Regex> = LazyLock::new(|| {
        js_regex(r"(?i)^\s*for(?:each)?\s*(?:\(\s*)?(?:(?:my|let|const|var)\s+)?\$?(\w+)\b")
            .unwrap()
    });
    let other: Vec<_> = other.lines().collect();
    let mut pending = HashMap::new();
    let mut previous: Option<usize> = None;
    for (row, line) in lines.iter().enumerate() {
        let code = line.trim();
        if HEADER.is_match(code) {
            pending.clear();
            previous = None;
        }
        if let Some(fields) = patterns.0.captures(code) {
            if id == "cil" {
                for (slot, entry) in fields.get(1).unwrap().as_str().split(',').enumerate() {
                    if let Some(name) = entry.split_whitespace().next_back() {
                        pending.insert(slot.to_string(), (row, name));
                    }
                }
            } else {
                let name = fields.get(2).or_else(|| fields.get(1)).unwrap().as_str();
                pending.insert(fields[1].to_owned(), (row, name));
            }
        }
        let peer = links.get(&row).and_then(|peers| peers.first()).copied();
        if let Some(slot) = patterns.1.captures(code)
            && let Some((definition, name)) = pending.remove(&slot[1])
        {
            if let Some(peer) = peer {
                connect(definition, peer);
            } else if let Some(header) = previous
                && let Some(binding) = other.get(header).and_then(|line| BINDING.captures(line))
                && &binding[1] == name
            {
                // A foreach folds the matching element fetch into the header.
                connect(row, header);
                connect(definition, header);
            }
        }
        previous = peer.or(previous);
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
    let mut bindings = [Bindings::new(), Bindings::new()];
    for (side, id) in ids.into_iter().enumerate() {
        let data = matches!(id, "nasm" | "gas" | "arm64" | "llvm" | "wat");
        let declaration = declarations(id);
        let slots = machine_patterns(id);
        if !data && declaration.is_none() && slots.is_none() {
            continue;
        }
        let mut links = Links::new();
        for &(a, b) in &result.line_map {
            let (row, peer) = if side == 0 { (a, b) } else { (b, a) };
            links.entry(row).or_default().push(peer);
        }
        let mut connect = |row, peer| {
            extra.insert(if side == 0 { (row, peer) } else { (peer, row) });
        };
        let text = if side == 0 { source } else { &result.text };
        let lines: Vec<_> = text.lines().collect();
        if data {
            text_definitions(&lines, id == "wat", &links, &mut connect);
        }
        if let Some(patterns) = slots {
            let other = if side == 0 { &result.text } else { source };
            machine_locals(&lines, id, patterns, &links, connect, other);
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
                &mut bindings[side],
            );
        }
    }
    if !extra.is_empty() {
        // Match declarations by name only within already related uses.
        for (a, b) in &result.line_map {
            if let (Some(left), Some(right)) = (bindings[0].get(a), bindings[1].get(b)) {
                for (key, &from) in left {
                    if let Some(&to) = right.get(key) {
                        extra.insert((from, to));
                    }
                }
            }
        }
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
