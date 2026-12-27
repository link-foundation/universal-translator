//! Reading of WebAssembly text (WAT) back into the stack machine code
//! described in [`super::lowering`]. WebAssembly is a stack machine too, so
//! most instructions map one to one. What the writer adds around the code is
//! undone first: the blocks that end at the labels, the dispatch loop with its
//! br_table, and the "$.stack.N" locals that carry the stack across a jump.

use std::cell::Cell;
use std::collections::{HashMap, HashSet};

use regex::Captures;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_io::HostIo;
use super::machine_reader_shared::{
    MAX_WASM_STATIC_TEXT_BYTES, ReadRule, Result, WASM_PAGE_BYTES, finish_instructions, fixed,
    group, integer, leading_comments, pattern_regex, procedure, program, read_error,
    read_instructions, rule, trimmed_lines, wasm_memory_text,
};
use super::machine_reader_shared::{exact, float, machine_types, real_arithmetic, typed_procedure};
use super::machine_wasm_handles::{
    WASM_HANDLE_SIGNATURE_MARKER, signature_lines, text_signature_lines,
};
use crate::emission_map::{clone_source_line, include_source_line, map_source_line};
use crate::meta::GrammarError;

const RELATION_PATTERN: &str = r"^(i64\.(?:eq|ne|lt_s|le_s|gt_s|ge_s))$";
const HEADER: &str = r#"^\(func (?:\$(\S+?)(?: \(export "main"\))?|\(export "main"\))((?: \(param \$\S+ i64\))*)( \(result i64\))?$"#;
const STATIC_ADDRESS: &str = r"^i32\.const ([0-9]+)$";
const NAMED_CALL: &str = r"^call \$(\S+)$";
const LOOP_HEADER: &str = r"^loop(?: (\$\S+))?$";
const BLOCK_HEADER: &str = r"^block(?: (\$\S+))?$";

fn wat_relation(relation: &str) -> &'static str {
    match relation {
        "i64.eq" => "equal",
        "i64.ne" => "notEqual",
        "i64.lt_s" => "less",
        "i64.le_s" => "lessOrEqual",
        "i64.gt_s" => "greater",
        _ => "greaterOrEqual",
    }
}

fn wat_arithmetic(operation: &str) -> &'static str {
    match operation {
        "i64.add" => "add",
        "i64.sub" => "subtract",
        "i64.mul" => "multiply",
        "i64.div_s" => "divide",
        _ => "remainder",
    }
}

fn wat_string(body: &str, line: &str) -> Result<Vec<u8>> {
    let source = body.as_bytes();
    let mut bytes = Vec::with_capacity(source.len());
    let mut index = 0;
    while index < source.len() {
        match source[index] {
            b'\\' => {
                index += 1;
                let escape = match source.get(index).copied() {
                    Some(b't') => b'\t',
                    Some(b'n') => b'\n',
                    Some(b'r') => b'\r',
                    Some(byte @ (b'"' | b'\'' | b'\\')) => byte,
                    _ => {
                        let digits = body.get(index..index + 2).unwrap_or_default();
                        if digits.len() != 2 || !digits.bytes().all(|byte| byte.is_ascii_hexdigit())
                        {
                            return Err(read_error(
                                "wat",
                                line,
                                "invalid or unsupported string escape",
                            ));
                        }
                        index += 1;
                        u8::from_str_radix(digits, 16).expect("two hexadecimal digits")
                    }
                };
                bytes.push(escape);
            }
            b'"' | 0..=0x1f | 0x7f => {
                return Err(read_error("wat", line, "unescaped character in string"));
            }
            byte => bytes.push(byte),
        }
        index += 1;
    }
    Ok(bytes)
}

struct WatMemory {
    size: Option<u64>,
    exported: bool,
    data: Vec<(u64, Vec<u8>)>,
    remaining: Cell<u64>,
}

impl WatMemory {
    fn read(lines: &[String]) -> Result<Self> {
        let memory = pattern_regex(r#"^\(memory( \(export "memory"\))? ([0-9]+)(?: ([0-9]+))?\)$"#);
        let segment = pattern_regex(r#"^\(data \(i32\.const ([0-9]+)\) "(.*)"\)$"#);
        let memory_keyword = pattern_regex(r"^\(memory\b");
        let data_keyword = pattern_regex(r"^\(data\b");
        let mut size = None;
        let mut exported = false;
        for line in lines.iter().filter(|line| memory_keyword.is_match(line)) {
            let found = memory
                .captures(line)
                .filter(|_| size.is_none())
                .ok_or_else(|| read_error("wat", line, "unsupported memory declaration"))?;
            let minimum = group(&found, 2).parse::<u64>().unwrap_or(u64::MAX);
            let maximum = found.get(3).map_or(65_536, |value| {
                value.as_str().parse::<u64>().unwrap_or(u64::MAX)
            });
            if minimum > maximum || maximum > 65_536 {
                return Err(read_error("wat", line, "unsupported memory declaration"));
            }
            size = Some(minimum * WASM_PAGE_BYTES);
            exported = found.get(1).is_some();
        }
        let mut data = Vec::new();
        for line in lines.iter().filter(|line| data_keyword.is_match(line)) {
            let found = segment
                .captures(line)
                .ok_or_else(|| read_error("wat", line, "unsupported data segment"))?;
            let start = group(&found, 1)
                .parse::<u32>()
                .map(u64::from)
                .map_err(|_| {
                    read_error("wat", line, "data segment is outside the initial memory")
                })?;
            let bytes = wat_string(group(&found, 2), line)?;
            if size.is_none_or(|size| start + bytes.len() as u64 > size) {
                return Err(read_error(
                    "wat",
                    line,
                    "data segment is outside the initial memory",
                ));
            }
            data.push((start, bytes));
        }
        Ok(Self {
            size,
            exported,
            data,
            remaining: Cell::new(MAX_WASM_STATIC_TEXT_BYTES),
        })
    }

    fn text_at(&self, address: &Captures, count: &Captures) -> Result<String> {
        let outside_memory = || {
            read_error(
                "wat",
                group(address, 0),
                "static text range is outside exported memory",
            )
        };
        let offset = group(address, 1)
            .parse::<i32>()
            .map_err(|_| outside_memory())? as u64;
        let length = group(count, 1)
            .parse::<u32>()
            .map_err(|_| outside_memory())? as u64;
        if !self.exported || self.size.is_none_or(|size| offset + length > size) {
            return Err(outside_memory());
        }
        self.remaining
            .set(self.remaining.get().checked_sub(length).ok_or_else(|| {
                read_error(
                    "wat",
                    group(count, 0),
                    "static text exceeds the supported total size",
                )
            })?);
        Ok(wasm_memory_text(
            self.data
                .iter()
                .map(|(start, bytes)| (*start, bytes.as_slice())),
            offset,
            length,
        ))
    }
}

/// What the writer wraps around the instructions is not part of the stack
/// machine code: blocks, the dispatch loop and its table, the unreachable
/// after the last return, and the locals that save the stack at a jump.
fn strip_frame(lines: &[String]) -> (Vec<String>, Vec<String>) {
    let block = pattern_regex(r"^(?:block|loop) \$\S+$");
    let end = pattern_regex(r"^end ;; (?:start|dispatch)$");
    let saved = pattern_regex(r"^local\.(?:set|get) \$\.stack\.\d+$");
    for (index, line) in lines.iter().enumerate() {
        let neighbor = if line.starts_with("local.set $.stack.") {
            index.checked_sub(1).and_then(|at| lines.get(at))
        } else if line.starts_with("local.get $.stack.") {
            lines.get(index + 1)
        } else {
            None
        };
        if let Some(neighbor) = neighbor {
            include_source_line(neighbor, line);
        }
    }
    let mut kept = Vec::new();
    let mut labels = Vec::new();
    for (index, line) in lines.iter().enumerate() {
        if let Some(table) = line.strip_prefix("br_table ") {
            let targets: Vec<&str> = table.split(' ').collect();
            labels = targets
                .get(1..targets.len().saturating_sub(1))
                .unwrap_or_default()
                .iter()
                .map(|target| target.get(1..).unwrap_or("").to_owned())
                .collect();
        }
        let frame = block.is_match(line)
            || end.is_match(line)
            || line == "unreachable"
            || line.starts_with("br_table ")
            || lines
                .get(index + 1)
                .is_some_and(|next| next.starts_with("br_table "))
            || saved.is_match(line);
        if !frame {
            kept.push(clone_source_line(line));
        }
    }
    (labels, kept)
}

fn inverted_comparison(line: &str) -> Option<&'static str> {
    Some(match line {
        "i64.eq" => "i64.ne",
        "i64.ne" => "i64.eq",
        "i64.lt_s" => "i64.ge_s",
        "i64.le_s" => "i64.gt_s",
        "i64.gt_s" => "i64.le_s",
        "i64.ge_s" => "i64.lt_s",
        _ => return None,
    })
}

enum WatControl<'a> {
    Block {
        label: Option<&'a str>,
        loop_exit: bool,
    },
    If {
        index: usize,
        has_else: bool,
    },
    Loop {
        index: usize,
        label: Option<&'a str>,
        guard: String,
        repeats: bool,
        break_at: Option<usize>,
    },
}

fn unconditional_control(
    target: &str,
    frames: &mut [WatControl<'_>],
    next: Option<&str>,
    after_next: Option<&str>,
) -> std::result::Result<Vec<String>, &'static str> {
    if let [
        ..,
        WatControl::Block { loop_exit, .. },
        WatControl::Loop {
            label,
            repeats,
            break_at: Some(_),
            ..
        },
    ] = frames
    {
        if (target != "0" && *label != Some(target))
            || next != Some("end")
            || after_next != Some("end")
        {
            return Err("expected a loop backedge before both ends");
        }
        *repeats = true;
        *loop_exit = true;
        return Ok(Vec::new());
    }

    let depth = frames
        .iter()
        .rev()
        .take_while(|frame| matches!(frame, WatControl::If { .. }))
        .count();
    let candidate = frames.iter().rev().nth(depth);
    if depth > 0
        && matches!(next, Some("end" | "else"))
        && let Some(WatControl::Loop { index, label, .. }) = candidate
        && (target == depth.to_string() || *label == Some(target))
    {
        return Ok(vec![format!("br $wat_loop_top{index}")]);
    }
    Err("unsupported structured control instruction")
}

fn lower_structured_control(body: &[String], slots: &mut Vec<String>) -> Result<Vec<String>> {
    let mut frames = Vec::new();
    let mut used_slots: HashSet<_> = slots.iter().cloned().collect();
    let mut result = Vec::new();
    let loop_header = pattern_regex(LOOP_HEADER);
    let block_header = pattern_regex(BLOCK_HEADER);
    for (index, line) in body.iter().enumerate() {
        let next = body.get(index + 1).map(String::as_str);
        let prior = index.checked_sub(1).map(|previous| body[previous].as_str());
        let has_predicate = prior.is_some_and(|comparison| {
            comparison == "i64.eqz" || inverted_comparison(comparison).is_some()
        });
        let error = |message| read_error("wat", line, message);
        let cycle = loop_header.captures(line);
        let block = block_header.captures(line);
        if (line == "if" || cycle.is_some() || block.is_some()) && frames.len() == 64 {
            return Err(error("structured control is nested too deeply"));
        }
        let lines = if let Some(block) = block {
            if !next.is_some_and(|next| loop_header.is_match(next)) {
                return Err(error("a block must wrap a pre-tested loop"));
            }
            frames.push(WatControl::Block {
                label: block.get(1).map(|label| label.as_str()),
                loop_exit: false,
            });
            Vec::new()
        } else if let Some(cycle) = cycle {
            let mut guard = format!("wat_loop_guard{index}");
            while !used_slots.insert(guard.clone()) {
                guard.push('_');
            }
            slots.push(guard.clone());
            frames.push(WatControl::Loop {
                index,
                label: cycle.get(1).map(|label| label.as_str()),
                guard: guard.clone(),
                repeats: false,
                break_at: None,
            });
            vec![
                "i64.const 1".into(),
                format!("local.set ${guard}"),
                format!("end ;; wat_loop_top{index}"),
                format!("local.get ${guard}"),
                "i64.const 0".into(),
                "i64.eq".into(),
                format!("br_if $wat_loop_exit{index}"),
            ]
        } else if line == "if" {
            if !has_predicate {
                return Err(error("if requires an integer comparison"));
            }
            frames.push(WatControl::If {
                index,
                has_else: false,
            });
            vec![format!("br_if $wat_else{index}")]
        } else if line == "else" {
            let Some(WatControl::If { index, has_else }) = frames.last_mut() else {
                return Err(error("unexpected else"));
            };
            if std::mem::replace(has_else, true) {
                return Err(error("unexpected else"));
            }
            vec![
                format!("br $wat_join{index}"),
                format!("end ;; wat_else{index}"),
            ]
        } else if let Some(target) = line.strip_prefix("br_if ") {
            if let [
                ..,
                WatControl::Block { label: outer, .. },
                WatControl::Loop {
                    label, break_at, ..
                },
            ] = frames.as_mut_slice()
                && *label != Some(target)
                && (target == "1" || *outer == Some(target))
                && has_predicate
                && break_at.is_none()
            {
                *break_at = Some(index);
                result.push(map_source_line(line, |_| {
                    format!("br_if $wat_exit_test{index}")
                }));
                continue;
            }
            const BRANCH_ERROR: &str =
                "expected a trailing integer comparison branch to the innermost loop";
            let Some(WatControl::Loop {
                label,
                guard,
                repeats,
                break_at: None,
                ..
            }) = frames.last_mut()
            else {
                return Err(error(BRANCH_ERROR));
            };
            if (target != "0" && *label != Some(target)) || next != Some("end") || !has_predicate {
                return Err(error(BRANCH_ERROR));
            }
            *repeats = true;
            vec![
                format!("br_if $wat_loop_again{index}"),
                "i64.const 0".into(),
                format!("local.set ${guard}"),
                format!("br $wat_loop_test{index}"),
                format!("end ;; wat_loop_again{index}"),
                format!("end ;; wat_loop_test{index}"),
            ]
        } else if let Some(target) = line.strip_prefix("br ") {
            unconditional_control(
                target,
                &mut frames,
                next,
                body.get(index + 2).map(String::as_str),
            )
            .map_err(error)?
        } else if line == "end" {
            match frames.pop() {
                Some(WatControl::Block {
                    loop_exit: true, ..
                }) => Vec::new(),
                Some(WatControl::Block { .. }) => {
                    return Err(error("a block must wrap a pre-tested loop"));
                }
                Some(WatControl::If { index, has_else }) => {
                    let mut lines = Vec::new();
                    if !has_else {
                        lines.push(format!("br $wat_join{index}"));
                        lines.push(format!("end ;; wat_else{index}"));
                    }
                    lines.push(format!("end ;; wat_join{index}"));
                    lines
                }
                Some(WatControl::Loop {
                    index,
                    guard,
                    repeats,
                    break_at,
                    ..
                }) => {
                    let mut lines = Vec::new();
                    if let Some(exit) = break_at {
                        if !repeats {
                            return Err(error("a pre-tested loop requires a backedge"));
                        }
                        lines.extend([
                            format!("br $wat_exit_test{exit}_join"),
                            format!("end ;; wat_exit_test{exit}"),
                            "i64.const 0".into(),
                            format!("local.set ${guard}"),
                            format!("end ;; wat_exit_test{exit}_join"),
                        ]);
                    } else if !repeats {
                        lines.extend(["i64.const 0".into(), format!("local.set ${guard}")]);
                    }
                    lines.push(format!("br $wat_loop_top{index}"));
                    lines.push(format!("end ;; wat_loop_exit{index}"));
                    lines
                }
                None => return Err(error("unexpected end")),
            }
        } else if (line.starts_with("block ")
            || line.starts_with("br ")
            || line.starts_with("end ")
            || line == "return")
            && (!frames.is_empty() || line != "return")
        {
            return Err(error("unsupported structured control instruction"));
        } else if line == "i64.eqz"
            && next.is_some_and(|next| next == "if" || next.starts_with("br_if "))
        {
            let relation = if next == Some("if") {
                "i64.ne"
            } else {
                "i64.eq"
            };
            vec!["i64.const 0".into(), relation.into()]
        } else if let Some(inverse) = inverted_comparison(line).filter(|_| next == Some("if")) {
            vec![inverse.into()]
        } else {
            result.push(clone_source_line(line));
            continue;
        };
        result.extend(lines.into_iter().map(|new| map_source_line(line, |_| new)));
    }
    if !frames.is_empty() {
        return Err(read_error(
            "wat",
            body.last().map_or("", String::as_str),
            "unclosed structured control",
        ));
    }
    Ok(result)
}

fn jump_target(labels: &[String], number: &str) -> Result<String> {
    number
        .parse::<usize>()
        .ok()
        .and_then(|number| number.checked_sub(1))
        .and_then(|index| labels.get(index))
        .cloned()
        .ok_or_else(|| GrammarError::new(format!("Unknown jump target {number}")))
}

fn one(instruction: Instruction) -> Result<Option<Vec<Option<Instruction>>>> {
    Ok(Some(vec![Some(instruction)]))
}

struct Frame<'a> {
    slot_names: &'a [String],
    labels: &'a [String],
    returns: bool,
    module: &'a WatModule,
}

struct WatModule {
    memory: WatMemory,
    counts: HashMap<String, usize>,
    builtins: HashMap<String, String>,
    io: HashMap<String, HostIo>,
}

fn compare_jumps<'a>(labels: &'a [String]) -> Vec<ReadRule<'a>> {
    let backward = [
        r"^i32\.const (\d+)$",
        r"^local\.set \$\.pc$",
        r"^br \$dispatch$",
    ];
    let mut rules = Vec::new();
    for kept in [false, true] {
        let condition: Vec<&str> = if kept {
            vec![r"^local\.set \$\.cond$", r"^local\.get \$\.cond$"]
        } else {
            Vec::new()
        };
        let mut forward = vec![RELATION_PATTERN];
        forward.extend(&condition);
        forward.push(r"^br_if \$(\S+)$");
        let last = forward.len() - 1;
        rules.push(rule(&forward, move |m| {
            Ok(Some(vec![Some(Instruction::CompareJump(
                wat_relation(group(&m[0], 1)),
                group(&m[last], 1).into(),
            ))]))
        }));
        let mut loop_back = vec![RELATION_PATTERN];
        loop_back.extend(&condition);
        loop_back.push(r"^if$");
        loop_back.extend(backward);
        loop_back.push(r"^end$");
        let number = loop_back.len() - 4;
        rules.push(rule(&loop_back, move |m| {
            Ok(Some(vec![Some(Instruction::CompareJump(
                wat_relation(group(&m[0], 1)),
                jump_target(labels, group(&m[number], 1))?,
            ))]))
        }));
    }
    rules
}

fn real_relation(operator: &str) -> &'static str {
    match operator {
        "eq" => "equal",
        "ne" => "notEqual",
        "lt" => "less",
        "le" => "lessOrEqual",
        "gt" => "greater",
        _ => "greaterOrEqual",
    }
}

fn wat_real_rules<'a>(labels: &'a [String]) -> Vec<ReadRule<'a>> {
    let operands = [
        "local.set $.real",
        "f64.reinterpret_i64",
        "local.get $.real",
        "f64.reinterpret_i64",
    ]
    .map(exact);
    let mut rules = Vec::new();
    for when in [true, false] {
        for kept in [true, false] {
            let mut prefix = operands.to_vec();
            prefix.push(r"^f64\.(eq|ne|lt|le|gt|ge)$".into());
            if !when {
                prefix.push(exact("i32.eqz"));
            }
            if kept {
                prefix.extend(["local.set $.cond", "local.get $.cond"].map(exact));
            }
            let mut forward = prefix.clone();
            forward.push(r"^br_if \$(\S+)$".into());
            rules.push(rule(&forward, move |m| {
                one(Instruction::CompareRealJump(
                    real_relation(group(&m[4], 1)),
                    group(m.last().expect("branch pattern"), 1).into(),
                    when,
                ))
            }));
            prefix.extend([
                exact("if"),
                r"^i32\.const (\d+)$".into(),
                exact("local.set $.pc"),
                exact("br $dispatch"),
                exact("end"),
            ]);
            rules.push(rule(&prefix, move |m| {
                one(Instruction::CompareRealJump(
                    real_relation(group(&m[4], 1)),
                    jump_target(labels, group(&m[m.len() - 4], 1))?,
                    when,
                ))
            }));
        }
    }
    let mut arithmetic = operands.to_vec();
    arithmetic.extend([
        r"^f64\.(add|sub|mul|div)$".into(),
        exact("i64.reinterpret_f64"),
    ]);
    rules.push(rule(&arithmetic, |m| {
        one(Instruction::RealArithmetic(real_arithmetic(group(
            &m[4], 1,
        ))))
    }));
    arithmetic[4] = exact("call $real_remainder");
    rules.extend([
        fixed(&arithmetic, vec![Instruction::RealArithmetic("remainder")]),
        rule(&[r"^f64\.const (\S+)$", r"^i64\.reinterpret_f64$"], |m| {
            one(Instruction::PushReal(float(group(&m[0], 1))?))
        }),
        fixed(
            &["f64.convert_i64_s", "i64.reinterpret_f64"].map(exact),
            vec![Instruction::ToReal],
        ),
        fixed(
            &["f64.reinterpret_i64", "f64.neg", "i64.reinterpret_f64"].map(exact),
            vec![Instruction::RealNegate],
        ),
        fixed(
            &["f64.reinterpret_i64", "call $print_real"].map(exact),
            vec![Instruction::PrintReal],
        ),
        fixed(
            &["i64.add", "i32.wrap_i64", "f64.load", "i64.reinterpret_f64"].map(exact),
            vec![Instruction::LoadRealElement],
        ),
        fixed(
            &[
                "local.set $.value",
                "i64.add",
                "i32.wrap_i64",
                "local.get $.value",
                "f64.reinterpret_i64",
                "f64.store",
            ]
            .map(exact),
            vec![Instruction::StoreRealElement],
        ),
    ]);
    rules
}

fn wat_rules<'a>(frame: &Frame<'a>) -> Vec<ReadRule<'a>> {
    let Frame {
        slot_names,
        labels,
        returns,
        module,
    } = *frame;
    let slot_of = move |name: &str| slot_names.iter().position(|known| known == name);
    let mut rules = vec![
        rule(&[r"^;; ?(.*)$"], |m| {
            one(Instruction::Comment(group(&m[0], 1).into()))
        }),
        fixed(
            &[
                r"^i64\.const -1$",
                r"^i64\.xor$",
                r"^i64\.const 1$",
                r"^i64\.add$",
            ],
            vec![Instruction::Negate],
        ),
        fixed(
            &[
                r"^i64\.const 8$",
                r"^i64\.sub$",
                r"^i32\.wrap_i64$",
                r"^i64\.load$",
            ],
            vec![Instruction::ArrayLength],
        ),
        fixed(
            &[r"^i64\.const 3$", r"^i64\.shl$"],
            vec![Instruction::ElementIndex],
        ),
        fixed(
            &[r"^i64\.add$", r"^i32\.wrap_i64$", r"^i64\.load$"],
            vec![Instruction::LoadElement],
        ),
        fixed(
            &[
                r"^local\.set \$\.value$",
                r"^i64\.add$",
                r"^i32\.wrap_i64$",
                r"^local\.get \$\.value$",
                r"^i64\.store$",
            ],
            vec![Instruction::StoreElement],
        ),
        fixed(
            &[r"^local\.tee \$\.dup$", r"^local\.get \$\.dup$"],
            vec![Instruction::Dup],
        ),
        rule(&[r"^i64\.const (-?\d+)$"], |m| {
            one(Instruction::Push(integer(group(&m[0], 1))?))
        }),
        rule(&[r"^local\.get \$(\S+)$"], move |m| {
            Ok(slot_of(group(&m[0], 1)).map(|index| vec![Some(Instruction::Load(index))]))
        }),
        rule(&[r"^local\.set \$(\S+)$"], move |m| {
            Ok(slot_of(group(&m[0], 1)).map(|index| vec![Some(Instruction::Store(index))]))
        }),
        fixed(&[r"^drop$"], vec![Instruction::Pop]),
        rule(&[r"^(i64\.(?:add|sub|mul|div_s|rem_s))$"], |m| {
            one(Instruction::Arithmetic(wat_arithmetic(group(&m[0], 1))))
        }),
    ];
    rules.extend(compare_jumps(labels));
    rules.extend([
        rule(
            &[
                r"^i32\.const (\d+)$",
                r"^local\.set \$\.pc$",
                r"^br \$dispatch$",
            ],
            move |m| one(Instruction::Jump(jump_target(labels, group(&m[0], 1))?)),
        ),
        rule(&[r"^br \$(\S+)$"], |m| {
            one(Instruction::Jump(group(&m[0], 1).into()))
        }),
        rule(&[r"^end ;; (\S+)$"], |m| {
            one(Instruction::Label(group(&m[0], 1).into()))
        }),
        fixed(
            &[r"^return$"],
            vec![if returns {
                Instruction::Return
            } else {
                Instruction::ReturnNothing
            }],
        ),
        fixed(&[r"^call \$new_array$"], vec![Instruction::NewArray]),
        rule(
            &[STATIC_ADDRESS, STATIC_ADDRESS, NAMED_CALL],
            move |m| match module.builtins.get(group(&m[2], 1)).map(String::as_str) {
                Some("text_value") => {
                    one(Instruction::TextValue(module.memory.text_at(&m[0], &m[1])?))
                }
                Some("print_text") => {
                    one(Instruction::PrintText(module.memory.text_at(&m[0], &m[1])?))
                }
                Some("print_error_text") => one(Instruction::PrintErrorText(
                    module.memory.text_at(&m[0], &m[1])?,
                )),
                _ => Ok(None),
            },
        ),
        rule(&[NAMED_CALL], move |m| {
            let name = group(&m[0], 1);
            if let Some(&operation) = module.io.get(name) {
                return one(Instruction::HostIo(operation));
            }
            match module.builtins.get(name).map(String::as_str) {
                Some("print_text_value") => one(Instruction::PrintTextValue),
                Some("print_integer") => one(Instruction::PrintInteger),
                Some("print_newline") => one(Instruction::PrintNewline),
                _ => Ok(module
                    .counts
                    .get(name)
                    .map(|&count| vec![Some(Instruction::Call(name.into(), count))])),
            }
        }),
    ]);
    rules.splice(0..0, wat_real_rules(labels));
    rules
}

fn read_wat_function(
    found: &Captures,
    comments: Vec<String>,
    lines: &[String],
    module: &WatModule,
) -> Result<Procedure> {
    let name = found.get(1).map(|name| name.as_str());
    let returns = found.get(3).is_some();
    let parameter = pattern_regex(r"\(param \$(\S+) i64\)");
    let parameters: Vec<String> = parameter
        .captures_iter(group(found, 2))
        .map(|item| group(&item, 1).to_owned())
        .collect();
    let local = pattern_regex(r"^\(local \$(\S+) i64\)$");
    let helper = pattern_regex(r"^\(local \$\.pc i32\)$|^\(local \$\.cond i32\)$");
    let mut slot_names = parameters.clone();
    let mut body = Vec::new();
    for line in lines {
        if let Some(declared) = local.captures(line) {
            if !group(&declared, 1).starts_with('.') {
                slot_names.push(group(&declared, 1).to_owned());
            }
        } else if !line.is_empty() && !helper.is_match(line) {
            body.push(clone_source_line(line));
        }
    }
    let (return_type, types) = machine_types(&mut body);
    let prefix = if body.first() == Some(&format!("i64.const {WASM_HANDLE_SIGNATURE_MARKER}")) {
        signature_lines(parameters.len(), &return_type, &types)
    } else {
        text_signature_lines(parameters.len(), &return_type, &types)
    };
    if body.starts_with(&prefix) {
        body.drain(..prefix.len());
    }
    let written_frame = name.is_some()
        && (body.iter().any(|line| line.starts_with("br_table "))
            || (body.iter().any(|line| line.starts_with("block $"))
                && body.iter().any(|line| line.starts_with("end ;; "))));
    let loop_header = pattern_regex(LOOP_HEADER);
    let block_header = pattern_regex(BLOCK_HEADER);
    let direct_control = body.iter().any(|line| {
        matches!(line.as_str(), "if" | "else" | "end")
            || loop_header.is_match(line)
            || block_header.is_match(line)
    });
    let (labels, instructions) = if written_frame || (name.is_some() && !direct_control) {
        strip_frame(&body)
    } else if direct_control {
        (
            Vec::new(),
            lower_structured_control(&body, &mut slot_names)?,
        )
    } else {
        (Vec::new(), body)
    };
    let frame = Frame {
        slot_names: &slot_names,
        labels: &labels,
        returns,
        module,
    };
    let raw = read_instructions(&instructions, &wat_rules(&frame), "wat")?;
    // A result-valued body can leave its result on the stack at its closing end.
    let code = finish_instructions(raw, returns && !written_frame);
    Ok(typed_procedure(
        procedure(
            name.unwrap_or("main").to_owned(),
            parameters.len(),
            slot_names,
            returns,
            comments,
            code,
        ),
        return_type,
        types,
    ))
}

/// Read supported WebAssembly text and recover the shared stack code.
pub fn read_wat(source: &str) -> Result<LoweredProgram> {
    let lines = trimmed_lines(source);
    let (comments, rest) = leading_comments(&lines, ";;", r"^\(module$");
    let header = pattern_regex(HEADER);
    let mut module = WatModule {
        memory: WatMemory::read(&rest)?,
        counts: HashMap::new(),
        builtins: HashMap::new(),
        io: HashMap::new(),
    };
    let mut names = HashSet::new();
    let imported = pattern_regex(r#"^\(import "env" "(\w+)" \(func \$([^\s)]+)(.*?)\)\)$"#);
    let start = pattern_regex(r"^\(start\b");
    for line in &rest {
        if start.is_match(line) {
            return Err(read_error("wat", line, "start functions are unsupported"));
        }
        if let Some(found) = imported.captures(line) {
            let external = group(&found, 1);
            let internal = group(&found, 2);
            let signature = group(&found, 3);
            if !names.insert(internal.to_owned()) {
                return Err(read_error("wat", line, "duplicate function binding"));
            }
            let operation = match external {
                "read_file_bytes_into_array" => Some(HostIo::ReadFileBytes),
                "write_file_bytes_from_array" => Some(HostIo::WriteFileBytes),
                _ => HostIo::from_wat_name(external),
            };
            if let Some(operation) = operation
                && external == operation.wat_import()
                && signature == format!(" {}", operation.wat_signature())
            {
                module.io.insert(internal.to_owned(), operation);
            }
            if matches!(
                (external, signature),
                ("text_value", " (param i32 i32) (result i64)")
                    | ("print_text_value", " (param i64)")
                    | ("print_integer", " (param i64)")
                    | ("print_newline", "")
                    | ("print_text", " (param i32 i32)")
                    | ("print_error_text", " (param i32 i32)")
            ) {
                module
                    .builtins
                    .insert(internal.to_owned(), external.to_owned());
            }
        }
        if let Some(found) = header.captures(line)
            && let Some(name) = found.get(1)
        {
            if !names.insert(name.as_str().to_owned()) {
                return Err(read_error("wat", line, "duplicate function binding"));
            }
            module.counts.insert(
                name.as_str().to_owned(),
                group(&found, 2).matches("(param ").count(),
            );
        }
    }
    let module_end = rest
        .iter()
        .rposition(|line| !line.is_empty() && !line.starts_with(";;"));
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    while index < rest.len() {
        let line = &rest[index];
        let found = header.captures(line);
        if let Some(text) = line.strip_prefix(";;") {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                text.strip_prefix(' ').unwrap_or(text).to_owned()
            }));
        } else if let Some(found) =
            found.filter(|found| !matches!(group(found, 1), "new_array" | "real_remainder"))
        {
            let end = rest[index..]
                .iter()
                .position(|item| item == ")")
                .map(|offset| index + offset)
                .filter(|&end| module_end.is_some_and(|last| end < last && rest[last] == ")"))
                .ok_or_else(|| read_error("wat", line, "the function or module is not closed"))?;
            items.push(read_wat_function(
                &found,
                std::mem::take(&mut pending),
                &rest[index + 1..end],
                &module,
            )?);
            index = end;
        } else if !line.is_empty() {
            pending.clear();
        }
        index += 1;
    }
    if !items.iter().any(|item| item.name == "main") {
        return Err(read_error("wat", "", "no main function"));
    }
    program(comments, items)
}

#[test]
fn implicit_return_preserves_the_origins_of_equal_loads() {
    use crate::emission_map::{capture, instruction_origins};
    let source = "(module
(func $main (result i64)
(local $alpha i64)
local.get $alpha
local.get $alpha
i64.sub
call $identity
)
(func $identity (param $x i64) (result i64)
local.get $x
)
)";
    capture(|| {
        let code = read_wat(source).unwrap().main.code;
        assert_eq!(code.last(), Some(&Instruction::Return));
        for (index, instruction) in code[..2].iter().enumerate() {
            let origins = instruction_origins(instruction);
            assert_eq!(origins.len(), 1);
            assert_eq!(origins[0].lines, [index + 3]);
        }
    });
}
