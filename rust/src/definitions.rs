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

// Procedure prologues lie outside the instructions owned by statements.
// Keep the signature grammar in common with the JavaScript mapper.
struct Routine {
    rows: Vec<usize>,
    parameters: HashMap<String, Option<usize>>,
}

type Headers = HashMap<usize, Routine>;

fn routine_key(name: &str) -> String {
    name.replace(['_', '-'], "").to_ascii_lowercase()
}

fn routine_rows(lines: &[&str], id: &str, row: usize, name: &str, args: &str) -> Vec<usize> {
    let mut rows = vec![row];
    let label = if id == "nasm" {
        row.checked_sub(1)
    } else {
        Some(row + 1)
    };
    if matches!(id, "nasm" | "gas" | "arm64")
        && let Some(label) = label
        && lines
            .get(label)
            .and_then(|line| line.trim().strip_suffix(':'))
            == Some(name)
    {
        rows.push(label);
    }
    if id == "agda"
        && lines
            .get(row + 1)
            .is_some_and(|line| line.trim().starts_with(&format!("f-{name} ")))
    {
        rows.push(row + 1);
    }
    if id == "fortran"
        && let Some(pattern) = declarations(id)
    {
        for (i, line) in lines.iter().enumerate().skip(row + 1) {
            let Some(fields) = pattern.captures(line.trim()) else {
                break;
            };
            if fields[1].split(',').any(|item| {
                args.split(',')
                    .any(|arg| item.trim().eq_ignore_ascii_case(arg.trim()))
            }) {
                rows.push(i);
            }
        }
    }
    rows
}

fn parameter_rows(
    lines: &[&str],
    id: &str,
    row: usize,
    args: &str,
) -> HashMap<String, Option<usize>> {
    static PERL: LazyLock<Regex> = LazyLock::new(|| js_regex(r"^my \(([^)]*)\) = @_;$").unwrap());
    static BASH: LazyLock<Regex> =
        LazyLock::new(|| js_regex(r"^local (\w+)=\$(?:\d+|\{\d+\})$").unwrap());
    let mut parameters = HashMap::new();
    let mut remember = |args: &str, owner: usize| {
        for word in args
            .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .filter(|w| !w.is_empty())
        {
            parameters
                .entry(routine_key(word))
                .and_modify(|r| *r = None)
                .or_insert(Some(owner));
        }
    };
    remember(args, row);
    if id == "perl"
        && let Some(fields) = lines
            .get(row + 1)
            .and_then(|line| PERL.captures(line.trim()))
    {
        remember(&fields[1], row + 1);
    }
    if id == "bash" {
        for (i, line) in lines.iter().enumerate().skip(row + 1) {
            let Some(fields) = BASH.captures(line.trim()) else {
                break;
            };
            remember(&fields[1], i);
        }
    }
    parameters
}

fn routines(text: &str, id: &str) -> HashMap<String, Option<Routine>> {
    static PATTERNS: LazyLock<HashMap<String, Regex>> = LazyLock::new(|| {
        let groups: Vec<(String, String)> =
            serde_json::from_str(include_str!("../../data/routine-headers.json")).unwrap();
        let mut patterns = HashMap::new();
        for (languages, pattern) in groups {
            let regex = js_regex(&format!("(?i){pattern}")).unwrap();
            for language in languages.split_whitespace() {
                patterns.insert(language.to_owned(), regex.clone());
            }
        }
        patterns
    });
    let mut index = HashMap::new();
    let (Some(pattern), Ok(syntax)) = (PATTERNS.get(id), language_syntax(id)) else {
        return index;
    };
    let lines: Vec<_> = text.lines().collect();
    // A signature inside a multiline comment or string is not a declaration.
    let mut skip = HashSet::new();
    for token in layout_tokens(&text.chars().collect::<Vec<_>>(), &Marks::of(&syntax)) {
        if matches!(token.kind, Kind::Comment | Kind::String) {
            skip.extend(token.line + 1..=token.last);
        }
    }
    for (row, line) in lines.iter().enumerate() {
        if skip.contains(&row) {
            continue;
        }
        let Some(fields) = pattern.captures(line.trim()) else {
            continue;
        };
        let name = &fields[1];
        let args = fields.get(2).map_or("", |m| m.as_str());
        let rows = routine_rows(&lines, id, row, name, args);
        let parameters = parameter_rows(&lines, id, row, args);
        index
            .entry(routine_key(name))
            .and_modify(|entry| *entry = None)
            .or_insert(Some(Routine { rows, parameters }));
    }
    index
}

fn routine_links(
    texts: [&str; 2],
    ids: [&str; 2],
    extra: &mut BTreeSet<(usize, usize)>,
) -> [Headers; 2] {
    let mut peers = [Headers::new(), Headers::new()];
    if !ids
        .iter()
        .any(|id| machine_patterns(id).is_some() || matches!(*id, "fortran" | "agda"))
    {
        return peers;
    }
    let mut right = routines(texts[1], ids[1]);
    for (key, a) in routines(texts[0], ids[0]) {
        if key.is_empty() || key == "main" {
            continue;
        }
        let (Some(a), Some(b)) = (a, right.remove(&key).flatten()) else {
            continue;
        };
        for &from in &a.rows {
            for &to in &b.rows {
                extra.insert((from, to));
            }
        }
        let rows = [a.rows[0], b.rows[0]];
        peers[0].insert(rows[0], b);
        peers[1].insert(rows[1], a);
    }
    peers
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
    headers: &Headers,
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
    let mut routine = None;
    for (row, line) in lines.iter().enumerate() {
        let code = line.trim();
        if HEADER.is_match(code) {
            pending.clear();
            routine = headers.get(&row);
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
            // Only JVM reads the parameter directly. The other prologues
            // store it before the first statement.
            let argument = match id {
                "cil" | "wat" => false,
                "jvm" => code.get(1..).is_some_and(|rest| rest.starts_with("load ")),
                _ => peer.is_none(),
            };
            if argument
                && let Some(owner) = routine
                    .and_then(|entry| entry.parameters.get(&routine_key(name)))
                    .copied()
                    .flatten()
            {
                connect(definition, owner);
                if peer.is_none() {
                    connect(row, owner);
                    continue;
                }
            }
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
    let headers = routine_links([source, &result.text], ids, &mut extra);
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
            machine_locals(&lines, id, patterns, &links, connect, other, &headers[side]);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignores_commented_and_ambiguous_routine_spellings() {
        let target = "scale_value:\n%push scale_value\n";
        let header = "function scaleValue(value) {";
        for text in [
            format!("/*\n{header}\n*/"),
            format!("{header}\n}}\nfunction scale_value() {{"),
        ] {
            let mut extra = BTreeSet::new();
            routine_links([&text, target], ["javascript", "nasm"], &mut extra);
            assert!(extra.is_empty());
        }
    }
}
