//! Helpers shared by the machine code readers (`machine_reader` and the
//! dialect readers next to it).

use std::collections::HashMap;
use std::sync::{LazyLock, RwLock};

use regex::{Captures, Regex};

use super::lowering::{Instruction, LoweredProgram, Procedure};
use crate::emission_map::{
    clone_source_line, cloned_source_lines, instruction_origins, line_origins, map_source_line,
    register_instructions, register_source_lines,
};
use crate::meta::GrammarError;

pub(super) type Result<T> = std::result::Result<T, GrammarError>;

/// A read instruction, or `None` for the "push rax" that keeps the result
/// of the call before it.
pub(super) type Raw = Option<Instruction>;

pub(super) type Build<'a> = Box<dyn Fn(&[Captures]) -> Result<Option<Vec<Raw>>> + 'a>;

/// Patterns that match consecutive lines, and the instructions they mean.
/// `build` may decline a match by returning `None`.
pub(super) struct ReadRule<'a> {
    pub(super) patterns: Vec<Regex>,
    pub(super) build: Build<'a>,
}

pub(super) fn rule<'a, S: AsRef<str>>(
    patterns: &[S],
    build: impl Fn(&[Captures]) -> Result<Option<Vec<Raw>>> + 'a,
) -> ReadRule<'a> {
    ReadRule {
        patterns: patterns
            .iter()
            .map(|pattern| pattern_regex(pattern.as_ref()))
            .collect(),
        build: Box::new(build),
    }
}

/// A rule that always yields the same instructions.
pub(super) fn fixed<'a, S: AsRef<str>>(patterns: &[S], code: Vec<Instruction>) -> ReadRule<'a> {
    rule(patterns, move |_| {
        Ok(Some(code.iter().cloned().map(Some).collect()))
    })
}

pub(super) fn pattern_regex(pattern: &str) -> Regex {
    // The instruction grammar repeats the same patterns for every procedure.
    // Keep the cache bounded even if a future reader generates new patterns.
    const LIMIT: usize = 512;
    static PATTERNS: LazyLock<RwLock<HashMap<String, Regex>>> =
        LazyLock::new(|| RwLock::new(HashMap::new()));
    if let Some(regex) = PATTERNS.read().expect("reader regex cache").get(pattern) {
        return regex.clone();
    }
    let regex = Regex::new(pattern).expect("reader patterns are valid regular expressions");
    let mut patterns = PATTERNS.write().expect("reader regex cache");
    if patterns.len() < LIMIT {
        patterns.insert(pattern.to_owned(), regex.clone());
    }
    regex
}

pub(super) fn read_error(target: &str, line: &str, message: &str) -> GrammarError {
    GrammarError::new(format!("Cannot read {target} line \"{line}\": {message}"))
}

/// Read instructions with a list of rules. The first rule that matches
/// wins, so longer sequences come first.
pub(super) fn read_instructions(
    lines: &[String],
    rules: &[ReadRule],
    target: &str,
) -> Result<Vec<Raw>> {
    let mut code = Vec::new();
    let mut origins = Vec::new();
    let mut index = 0;
    'lines: while index < lines.len() {
        if let Some((instruction, length)) =
            super::machine_stack_arguments::read_stack_call(&lines[index..], target)
        {
            let source = lines[index..index + length]
                .iter()
                .flat_map(|line| line_origins(line))
                .collect::<Vec<_>>();
            origins.push((code.len(), source));
            code.push(Some(instruction));
            index += length;
            continue;
        }
        for rule in rules {
            let matches: Option<Vec<Captures>> = rule
                .patterns
                .iter()
                .enumerate()
                .map(|(offset, pattern)| {
                    lines
                        .get(index + offset)
                        .and_then(|line| pattern.captures(line))
                })
                .collect();
            if let Some(matches) = matches
                && let Some(built) = (rule.build)(&matches)?
            {
                let source = lines[index..index + rule.patterns.len()]
                    .iter()
                    .flat_map(|line| line_origins(line))
                    .collect::<Vec<_>>();
                for instruction in built {
                    origins.push((code.len(), source.clone()));
                    code.push(instruction);
                }
                index += rule.patterns.len();
                continue 'lines;
            }
        }
        return Err(read_error(target, &lines[index], "unknown instruction"));
    }
    register_instructions(&code, origins);
    Ok(code)
}

pub(super) fn without_results(code: Vec<Raw>) -> Vec<Instruction> {
    finish_instructions(code, false)
}

pub(super) fn finish_instructions(code: Vec<Raw>, implicit_return: bool) -> Vec<Instruction> {
    let owners: Vec<_> = code.iter().map(instruction_origins).collect();
    let mut result = Vec::new();
    let mut origins = Vec::new();
    for (instruction, origin) in code.into_iter().zip(owners) {
        if let Some(instruction) = instruction {
            origins.push((result.len(), origin));
            result.push(instruction);
        }
    }
    // Finish growing the buffer before registering instruction addresses.
    if implicit_return && !result.contains(&Instruction::Return) {
        result.push(Instruction::Return);
    }
    register_instructions(&result, origins);
    result
}

/// Split a file into the program comments (before the first line that
/// starts the program) and the rest.
pub(super) fn leading_comments(
    lines: &[String],
    prefix: &str,
    start: &str,
) -> (Vec<String>, Vec<String>) {
    let start = pattern_regex(start);
    match lines.iter().position(|line| start.is_match(line)) {
        Some(first) => {
            let comments = lines[..first]
                .iter()
                .filter(|line| line.starts_with(prefix))
                .map(|line| {
                    map_source_line(line, |line| {
                        line[prefix.len()..].trim_start_matches(' ').to_owned()
                    })
                })
                .collect();
            (comments, cloned_source_lines(&lines[first..]))
        }
        None => (
            Vec::new(),
            lines
                .last()
                .map(|line| clone_source_line(line))
                .into_iter()
                .collect(),
        ),
    }
}

pub(super) fn integer(text: &str) -> Result<f64> {
    const SAFE: f64 = 9_007_199_254_740_991.0;
    match text.parse::<f64>() {
        Ok(value) if value.abs() <= SAFE => Ok(value),
        _ => Err(GrammarError::new(format!(
            "The integer {text} is outside the supported range"
        ))),
    }
}

pub(super) fn group<'t>(captures: &'t Captures, index: usize) -> &'t str {
    captures.get(index).map_or("", |found| found.as_str())
}

pub(super) fn trimmed_lines(source: &str) -> Vec<String> {
    let mut lines = source
        .split('\n')
        .map(|line| line.trim().to_owned())
        .collect::<Vec<_>>();
    // Register physical positions before discarding blank instruction lines.
    register_source_lines(source, &lines);
    lines.retain(|line| !line.is_empty());
    lines
}

/// The program after reading: "main" is the entry point.
pub(super) fn program(comments: Vec<String>, mut items: Vec<Procedure>) -> Result<LoweredProgram> {
    let position = items
        .iter()
        .position(|item| item.name == "main")
        .ok_or_else(|| GrammarError::new("The machine program has no entry point"))?;
    let main = items.remove(position);
    Ok(LoweredProgram {
        comments,
        functions: items,
        main,
    })
}

pub(super) fn procedure(
    name: String,
    parameter_count: usize,
    slot_names: Vec<String>,
    returns: bool,
    comments: Vec<String>,
    code: Vec<Instruction>,
) -> Procedure {
    Procedure {
        name,
        parameter_count,
        slot_count: slot_names.len(),
        slot_arrays: vec![false; slot_names.len()],
        slot_types: Vec::new(),
        return_type: String::new(),
        slot_names,
        returns,
        max_depth: 0,
        comments,
        code,
    }
}

/// "call f" followed by the instruction that pushes the result keeps the
/// result of f; the rules read that instruction as `None`. A call without it
/// is a call to a function that returns nothing.
pub(super) fn resolve_results(raw: Vec<Raw>, target: &str, line: &str) -> Result<Vec<Instruction>> {
    let owners: Vec<_> = raw.iter().map(instruction_origins).collect();
    let mut code: Vec<Instruction> = Vec::new();
    let mut origins: Vec<(usize, crate::emission_map::Origins)> = Vec::new();
    for (instruction, origin) in raw.into_iter().zip(owners) {
        match instruction {
            Some(instruction) => {
                origins.push((code.len(), origin));
                code.push(instruction);
            }
            None if matches!(code.last(), Some(Instruction::Call(..))) => {
                if let Some((_, previous)) = origins.last_mut() {
                    previous.extend(origin);
                }
            }
            None => return Err(read_error(target, line, "not after a call")),
        }
    }
    register_instructions(&code, origins);
    Ok(code)
}

/// A pattern that matches a whole line exactly.
pub(super) fn exact(line: &str) -> String {
    format!("^{}$", regex::escape(line))
}

/// The text that bytes spell.
pub(super) fn decode_bytes(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

pub(super) const WASM_PAGE_BYTES: u64 = 65_536;
pub(super) const MAX_WASM_STATIC_TEXT_BYTES: u64 = 4 * 1024 * 1024;

pub(super) fn wasm_memory_text<'a>(
    data: impl Iterator<Item = (u64, &'a [u8])>,
    offset: u64,
    length: u64,
) -> String {
    let end = offset + length;
    let mut text = vec![0; length as usize];
    // Memory is initially zero. Later segments take precedence in overlaps.
    for (start, bytes) in data {
        let first = start.max(offset);
        let last = (start + bytes.len() as u64).min(end);
        if first < last {
            text[(first - offset) as usize..(last - offset) as usize]
                .copy_from_slice(&bytes[(first - start) as usize..(last - start) as usize]);
        }
    }
    decode_bytes(&text)
}

pub(super) fn float(text: &str) -> Result<f64> {
    text.parse()
        .map_err(|_| GrammarError::new(format!("Invalid real number {text}")))
}

pub(super) fn real_bits(text: &str) -> Result<f64> {
    u64::from_str_radix(&text[2..], 16)
        .map(f64::from_bits)
        .map_err(|_| GrammarError::new(format!("Invalid binary64 value {text}")))
}

pub(super) fn real_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "add",
        "sub" => "subtract",
        "mul" => "multiply",
        "div" => "divide",
        _ => "remainder",
    }
}

pub(super) fn real_comparisons() -> impl Iterator<Item = (&'static str, bool)> {
    [true, false].into_iter().flat_map(|when| {
        [
            "equal",
            "notEqual",
            "less",
            "lessOrEqual",
            "greater",
            "greaterOrEqual",
        ]
        .into_iter()
        .map(move |operator| (operator, when))
    })
}

pub(super) fn machine_types(lines: &mut Vec<String>) -> (String, Vec<String>) {
    let prefix = pattern_regex(
        r"^(?:;;?|#|//) @types((?: (?:real|text|boolean|array(?:<(?:real|text)>)?|_))+)$",
    );
    let Some(index) = lines.iter().position(|line| prefix.is_match(line)) else {
        return (String::new(), Vec::new());
    };
    let line = lines.remove(index);
    let captures = prefix.captures(&line).expect("matched type declaration");
    let mut types = group(&captures, 1).split_whitespace().map(|kind| {
        if kind == "_" {
            String::new()
        } else {
            kind.to_owned()
        }
    });
    (types.next().unwrap_or_default(), types.collect())
}

pub(super) fn merge_slot_types(
    mut abi_types: Vec<String>,
    machine_types: Vec<String>,
) -> Vec<String> {
    for (abi_type, kind) in abi_types.iter_mut().zip(machine_types) {
        if !kind.is_empty() {
            *abi_type = kind;
        }
    }
    abi_types
}

pub(super) fn typed_procedure(
    mut item: Procedure,
    return_type: String,
    types: Vec<String>,
) -> Procedure {
    item.return_type = return_type;
    item.slot_types = types;
    item
}

// Test for each wrap without computing a signed sum outside the i32 range.
pub(super) fn i32_add_procedure(name: String) -> Procedure {
    use Instruction::{Arithmetic, CompareJump, Jump, Label, Load, Push, Return};
    let mut code = Vec::new();
    for (direction, limit, other_limit, offset, sign, no_wrap) in [
        ("positive", i32::MAX, i32::MIN, -1.0, "less", "lessOrEqual"),
        (
            "negative",
            i32::MIN,
            i32::MAX,
            1.0,
            "greaterOrEqual",
            "greaterOrEqual",
        ),
    ] {
        let next = format!("after_{direction}");
        let done = format!("{next}_done");
        let gap = || [Push(f64::from(limit)), Load(1), Arithmetic("subtract")];
        code.extend([Load(1), Push(0.0), CompareJump(sign, next.clone()), Load(0)]);
        code.extend(gap());
        code.extend([CompareJump(no_wrap, next.clone()), Load(0)]);
        code.extend(gap());
        code.extend([
            Arithmetic("subtract"),
            Push(offset),
            Arithmetic("add"),
            Push(f64::from(other_limit)),
            Arithmetic("add"),
            Return,
            Jump(done.clone()),
            Label(next),
            Label(done),
        ]);
    }
    code.extend([Load(0), Load(1), Arithmetic("add"), Return]);
    procedure(
        name,
        2,
        vec!["first".into(), "second".into()],
        true,
        Vec::new(),
        code,
    )
}

pub(super) fn i32_subtract_procedure(name: String, add: String) -> Procedure {
    use Instruction::{Arithmetic, Call, Load, Push, Return, Store};
    // Complementing a signed operand with -1 - value stays in range.
    procedure(
        name,
        2,
        vec!["first".into(), "second".into(), "sum".into()],
        true,
        Vec::new(),
        vec![
            Push(-1.0),
            Load(0),
            Arithmetic("subtract"),
            Load(1),
            Call(add, 2),
            Store(2),
            Push(-1.0),
            Load(2),
            Arithmetic("subtract"),
            Return,
        ],
    )
}

pub(super) fn signed_remainder_procedure(name: String) -> Procedure {
    use Instruction::{Arithmetic, CompareJump, Jump, Label, Load, Push, Return, Trap};
    procedure(
        name,
        2,
        vec!["dividend".into(), "divisor".into()],
        true,
        Vec::new(),
        vec![
            Load(1),
            Push(0.0),
            CompareJump("notEqual", "nonzero".into()),
            Trap,
            Jump("checked".into()),
            Label("nonzero".into()),
            Label("checked".into()),
            // Avoid signed overflow in C for the minimum integer modulo -1.
            Load(1),
            Push(-1.0),
            CompareJump("notEqual", "ordinary".into()),
            Push(0.0),
            Return,
            Jump("finished".into()),
            Label("ordinary".into()),
            Label("finished".into()),
            Load(0),
            Load(1),
            Arithmetic("remainder"),
            // ECMAScript produces negative zero for an exact negative dividend.
            Push(0.0),
            Arithmetic("add"),
            Return,
        ],
    )
}
