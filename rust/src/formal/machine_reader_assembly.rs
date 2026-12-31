//! Reading of x86-64 (AT&T syntax) and AArch64 assembly in GNU as back into
//! the stack machine code described in [`super::lowering`]. The readers match
//! the instruction sequences that [`super::machine_assembly`] writes.

use std::collections::HashMap;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_native_io::{ErrorTextReader, NativeAbi, ReadOnlyData, c_strings};
use super::machine_reader_shared::{
    ReadRule, Result, decode_bytes, exact, fixed, group, integer, leading_comments, pattern_regex,
    procedure, program, read_error, read_instructions, resolve_results, rule, trimmed_lines,
};
use super::machine_reader_shared::{
    machine_types, real_arithmetic, real_bits, real_comparisons, typed_procedure,
};
use super::machine_reals::{arm_condition, native_source, x86_jump};
use super::machine_stack_arguments::REGISTERS;
use crate::emission_map::cloned_source_lines;
use crate::meta::GrammarError;

const ARM_SAVE_FRAME: &str = "stp x29, x30, [sp, #-16]!";
const ARM_SET_FRAME: &str = "mov x29, sp";
const ARM_RESTORE_FRAME: &str = "ldp x29, x30, [sp], #16";
const ARM_ZERO_STATUS: &str = r"^mov [wx]0, #0$";

fn gas_relation(jump: &str) -> Option<&'static str> {
    Some(match jump {
        "je" => "equal",
        "jne" => "notEqual",
        "jl" => "less",
        "jle" => "lessOrEqual",
        "jg" => "greater",
        "jge" => "greaterOrEqual",
        _ => return None,
    })
}

fn arm_relation(condition: &str) -> Option<&'static str> {
    Some(match condition {
        "eq" => "equal",
        "ne" => "notEqual",
        "lt" => "less",
        "le" => "lessOrEqual",
        "gt" => "greater",
        "ge" => "greaterOrEqual",
        _ => return None,
    })
}

const GAS_ARITHMETIC: [(&[&str], &str); 5] = [
    (&["addq %rcx, %rax"], "add"),
    (&["subq %rcx, %rax"], "subtract"),
    (&["imulq %rcx, %rax"], "multiply"),
    (&["cqto", "idivq %rcx", "movq %rdx, %rax"], "remainder"),
    (&["cqto", "idivq %rcx"], "divide"),
];

const ARM_ARITHMETIC: [(&[&str], &str); 5] = [
    (&["add x0, x0, x1"], "add"),
    (&["sub x0, x0, x1"], "subtract"),
    (&["mul x0, x0, x1"], "multiply"),
    (&["sdiv x2, x0, x1", "msub x0, x2, x1, x0"], "remainder"),
    (&["sdiv x0, x0, x1"], "divide"),
];

fn arm_push() -> String {
    exact("str x0, [sp, #-16]!")
}

fn arm_pop(register: &str) -> String {
    exact(&format!("ldr {register}, [sp], #16"))
}

fn arm_epilogue() -> Vec<String> {
    vec![
        exact("mov sp, x29"),
        r"^add sp, sp, #\d+$".into(),
        exact(ARM_RESTORE_FRAME),
        exact("ret"),
    ]
}

/// The bytes of a ".asciz" string, with its escapes undone.
fn asciiz_bytes(literal: &str) -> Vec<u8> {
    let characters: Vec<char> = literal.chars().collect();
    let mut bytes: Vec<u8> = Vec::new();
    let mut index = 0;
    while index < characters.len() {
        let character = characters[index];
        index += 1;
        if character != '\\' {
            bytes.extend(character.to_string().as_bytes());
            continue;
        }
        let digits: String = characters[index..]
            .iter()
            .take(3)
            .take_while(|digit| ('0'..='7').contains(digit))
            .collect();
        if digits.is_empty() {
            if let Some(&escaped) = characters.get(index) {
                let mapped = match escaped {
                    'n' => '\n',
                    't' => '\t',
                    other => other,
                };
                bytes.extend(mapped.to_string().as_bytes());
                index += 1;
            }
        } else {
            bytes.push(u8::from_str_radix(&digits, 8).unwrap_or(0));
            index += digits.len();
        }
    }
    bytes
}

fn assembly_texts(lines: &[String]) -> HashMap<String, String> {
    let declaration = pattern_regex(r#"^(text_\d+): \.asciz "(.*)"$"#);
    lines
        .iter()
        .filter_map(|line| declaration.captures(line))
        .map(|found| {
            (
                group(&found, 1).to_owned(),
                decode_bytes(&asciiz_bytes(group(&found, 2))),
            )
        })
        .collect()
}

fn print_assembly_text(
    target: &str,
    texts: &HashMap<String, String>,
    line: &str,
    label: &str,
) -> Result<Instruction> {
    let value = texts
        .get(label)
        .ok_or_else(|| read_error(target, line, "print_text requires a defined UTF-8 string"))?;
    Ok(Instruction::PrintText(value.clone()))
}

struct AssemblyFunction {
    name: String,
    comments: Vec<String>,
    body: Vec<String>,
}

/// The functions of a file: ".type name, @function" (or %function), the label
/// and the lines up to ".size name".
fn assembly_functions(
    lines: &[String],
    prefix: &str,
    target: &str,
) -> Result<Vec<AssemblyFunction>> {
    let header = pattern_regex(r"^\.type (\w+), [@%]function$");
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    while index < lines.len() {
        let line = &lines[index];
        if let Some(text) = line.strip_prefix(prefix) {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                text.strip_prefix(' ').unwrap_or(text).to_owned()
            }));
        } else if let Some(found) = header.captures(line) {
            let name = group(&found, 1).to_owned();
            if lines.get(index + 1) != Some(&format!("{name}:")) {
                return Err(read_error(target, line, "no label for the function"));
            }
            let size = format!(".size {name},");
            let end = (index + 1..lines.len())
                .find(|&at| lines[at].starts_with(&size))
                .ok_or_else(|| read_error(target, line, "no .size for the function"))?;
            items.push(AssemblyFunction {
                name,
                comments: std::mem::take(&mut pending),
                body: cloned_source_lines(&lines[index + 2..end]),
            });
            index = end;
        } else if !line.is_empty() {
            pending.clear();
        }
        index += 1;
    }
    Ok(items)
}

/// The stack slots are the ".set name.slot, offset" lines at the top of a
/// function, in slot order; a symbol is the function name, a dot and the slot.
fn read_slots(
    name: &str,
    body: &[String],
    target: &str,
) -> Result<(Vec<String>, HashMap<String, usize>, usize)> {
    let declaration = pattern_regex(r"^\.set ([\w.]+), -?\d+$");
    let mut symbols = Vec::new();
    let mut slots = HashMap::new();
    let mut index = 0;
    while let Some(line) = body.get(index).filter(|line| line.starts_with(".set ")) {
        let symbol = declaration
            .captures(line)
            .map(|found| group(&found, 1).to_owned())
            .filter(|symbol| symbol.starts_with(&format!("{name}.")))
            .ok_or_else(|| read_error(target, line, "expected a stack slot"))?;
        slots.insert(symbol.clone(), slots.len());
        symbols.push(symbol);
        index += 1;
    }
    Ok((symbols, slots, index))
}

fn slot_lookup(slots: &HashMap<String, usize>) -> impl Fn(&str) -> Result<usize> + Copy + '_ {
    move |symbol| {
        slots
            .get(symbol)
            .copied()
            .ok_or_else(|| GrammarError::new(format!("Unknown stack slot \"{symbol}\"")))
    }
}

struct Finished<'a> {
    name: &'a str,
    comments: Vec<String>,
    symbols: Vec<String>,
    parameter_count: usize,
    raw: Vec<Option<Instruction>>,
    target: &'a str,
    marker: &'a str,
    return_type: String,
    types: Vec<String>,
}

fn finish_function(parts: Finished) -> Result<Procedure> {
    let code = resolve_results(parts.raw, parts.target, parts.marker)?;
    let returns = code.contains(&Instruction::Return);
    let prefix = parts.name.len() + 1;
    Ok(typed_procedure(
        procedure(
            parts.name.to_owned(),
            parts.parameter_count,
            parts
                .symbols
                .iter()
                .map(|symbol| symbol[prefix..].to_owned())
                .collect(),
            returns,
            parts.comments,
            code,
        ),
        parts.return_type,
        parts.types,
    ))
}

fn local_label<'a>(label: &'a str, name: &str) -> Option<&'a str> {
    label
        .strip_prefix(name)?
        .strip_prefix('_')
        .filter(|suffix| !suffix.is_empty())
}

fn call_rule<'a>(patterns: Vec<String>, count: usize) -> ReadRule<'a> {
    rule(&patterns, move |m| {
        let callee = group(&m[count], 1);
        if matches!(callee, "print_integer" | "print_text" | "print_newline") {
            return Ok((count == 1 && callee == "print_integer")
                .then(|| vec![Some(Instruction::PrintInteger)]));
        }
        Ok(Some(vec![Some(Instruction::Call(callee.into(), count))]))
    })
}

fn label_rule<'a>(
    pattern: &str,
    name: &'a str,
    instruction: impl Fn(String) -> Instruction + 'a,
) -> ReadRule<'a> {
    rule(&[pattern], move |m| {
        Ok(local_label(group(&m[0], 1), name)
            .map(|suffix| vec![Some(instruction(suffix.to_owned()))]))
    })
}

// ---------------------------------------------------------------------------
// x86-64 in GNU as, AT&T syntax
// ---------------------------------------------------------------------------

fn read_only_data(lines: &[String], comment: &str) -> ReadOnlyData {
    let label = pattern_regex(r"^([$.A-Za-z_][$.A-Za-z0-9_]*):$");
    let declaration = pattern_regex(
        r#"^(?:([$.A-Za-z_][$.A-Za-z0-9_]*): )?\.(?:asciz|string) "((?:[^"\\]|\\(?:[0-3][0-7]{2}|[nt"\\]))*)"$"#,
    );
    let mut texts = HashMap::new();
    let mut reading = false;
    let mut pending = None;
    for line in lines {
        if line == ".section .rodata" {
            reading = true;
            pending = None;
        } else if reading && !line.is_empty() && !line.starts_with(comment) {
            let Some(found) = declaration.captures(line) else {
                pending = label
                    .captures(line)
                    .and_then(|found| found.get(1))
                    .map(|symbol| symbol.as_str());
                reading = pending.is_some();
                continue;
            };
            let Some(symbol) = found.get(1).map(|name| name.as_str()).or(pending.take()) else {
                reading = false;
                continue;
            };
            pending = None;
            let mut bytes = asciiz_bytes(group(&found, 2));
            bytes.push(0);
            texts.insert(symbol.to_owned(), bytes);
        }
    }
    texts
}

fn gas_rules<'a>(
    name: &'a str,
    texts: &'a HashMap<String, String>,
    puts_texts: &'a HashMap<String, String>,
    slots: &'a HashMap<String, usize>,
) -> Vec<ReadRule<'a>> {
    let slot = slot_lookup(slots);
    let operands = [
        "popq %rcx",
        "popq %rax",
        "movq %rax, %xmm0",
        "movq %rcx, %xmm1",
    ];
    let result = ["movq %xmm0, %rax", "pushq %rax"];
    let mut real_rules = vec![
        rule(
            &[r"(?i)^movabsq \$(0x[0-9a-f]{16}), %rax$", r"^pushq %rax$"],
            |m| {
                Ok(Some(vec![Some(Instruction::PushReal(real_bits(group(
                    &m[0], 1,
                ))?))]))
            },
        ),
        fixed(
            &["popq %rax", "cvtsi2sdq %rax, %xmm0", result[0], result[1]].map(exact),
            vec![Instruction::ToReal],
        ),
        fixed(&[exact("btcq $63, (%rsp)")], vec![Instruction::RealNegate]),
        fixed(
            &["popq %rax", "movq %rax, %xmm0", "call ut_print_real"].map(exact),
            vec![Instruction::PrintReal],
        ),
    ];
    let mut arithmetic = operands.map(exact).to_vec();
    arithmetic.push(r"^(add|sub|mul|div)sd %xmm1, %xmm0$".into());
    arithmetic.extend(result.map(exact));
    real_rules.push(rule(&arithmetic, |m| {
        Ok(Some(vec![Some(Instruction::RealArithmetic(
            real_arithmetic(group(&m[4], 1)),
        ))]))
    }));
    let remainder = operands
        .into_iter()
        .chain([
            "movq %rsp, %r11",
            "andq $-16, %rsp",
            "pushq %r11",
            "subq $8, %rsp",
            "call ut_real_remainder",
            "movq 8(%rsp), %rsp",
        ])
        .chain(result)
        .map(exact)
        .collect::<Vec<_>>();
    real_rules.push(fixed(
        &remainder,
        vec![Instruction::RealArithmetic("remainder")],
    ));
    for (relation, when) in real_comparisons() {
        let written = x86_jump(relation, "", when, true);
        let mut lines = operands.map(exact).to_vec();
        lines.push(exact("ucomisd %xmm1, %xmm0"));
        lines.extend(written[..written.len() - 1].iter().map(|line| exact(line)));
        lines.push(r"^jnz \.L(\w+)$".into());
        real_rules.push(rule(&lines, move |m| {
            let target = group(m.last().expect("branch pattern"), 1);
            Ok(local_label(target, name).map(|target| {
                vec![Some(Instruction::CompareRealJump(
                    relation,
                    target.into(),
                    when,
                ))]
            }))
        }));
    }
    let mut rules = NativeAbi::Gas.rules(texts);
    rules.extend(vec![
        rule(&[r"^# ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(&[r"^pushq \$(-?\d+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Push(integer(group(
                &m[0], 1,
            ))?))]))
        }),
        rule(
            &[r"^movabsq \$(-?\d+), %rax$".to_owned(), exact("pushq %rax")],
            |m| {
                Ok(Some(vec![Some(Instruction::Push(integer(group(
                    &m[0], 1,
                ))?))]))
            },
        ),
        rule(&[r"^pushq ([\w.]+)\(%rbp\)$"], move |m| {
            Ok(Some(vec![Some(Instruction::Load(slot(group(&m[0], 1))?))]))
        }),
        rule(
            &[
                exact("popq %rax"),
                r"^movq %rax, ([\w.]+)\(%rbp\)$".to_owned(),
            ],
            move |m| Ok(Some(vec![Some(Instruction::Store(slot(group(&m[1], 1))?))])),
        ),
        fixed(
            &[exact("popq %rax"), exact("leave"), exact("ret")],
            vec![Instruction::Return],
        ),
        fixed(
            &[
                exact("popq %rsi"),
                exact("popq %rdi"),
                exact("call new_array"),
                exact("pushq %rax"),
            ],
            vec![Instruction::NewArray],
        ),
        fixed(&[exact("pushq (%rsp)")], vec![Instruction::Dup]),
        fixed(
            &[
                exact("popq %rcx"),
                exact("popq %rax"),
                exact("pushq (%rax,%rcx,8)"),
            ],
            vec![Instruction::ElementIndex, Instruction::LoadElement],
        ),
        fixed(
            &[
                exact("popq %rdx"),
                exact("popq %rcx"),
                exact("popq %rax"),
                exact("movq %rdx, (%rax,%rcx,8)"),
            ],
            vec![Instruction::StoreElement],
        ),
        fixed(
            &[exact("popq %rax"), exact("pushq -8(%rax)")],
            vec![Instruction::ArrayLength],
        ),
        fixed(&[exact("addq $8, %rsp")], vec![Instruction::Pop]),
    ]);
    for (lines, operation) in GAS_ARITHMETIC {
        let mut patterns = vec![exact("popq %rcx"), exact("popq %rax")];
        patterns.extend(lines.iter().map(|line| exact(line)));
        patterns.push(exact("pushq %rax"));
        rules.push(fixed(&patterns, vec![Instruction::Arithmetic(operation)]));
    }
    rules.extend([
        rule(
            &[
                exact("popq %rcx"),
                exact("popq %rax"),
                exact("cmpq %rcx, %rax"),
                r"^(j\w+) \.L(\w+)$".to_owned(),
            ],
            move |m| {
                let jump = gas_relation(group(&m[3], 1)).zip(local_label(group(&m[3], 2), name));
                Ok(jump.map(|(relation, label)| {
                    vec![Some(Instruction::CompareJump(relation, label.into()))]
                }))
            },
        ),
        fixed(&[exact("negq (%rsp)")], vec![Instruction::Negate]),
        label_rule(r"^\.L(\w+):$", name, Instruction::Label),
        label_rule(r"^jmp \.L(\w+)$", name, Instruction::Jump),
        rule(
            &[
                r"^leaq ([$.A-Za-z_][$.\w]*)\(%rip\), %rdi$".to_owned(),
                exact("call print_text"),
            ],
            move |m| {
                let text = print_assembly_text("gas", texts, group(&m[0], 0), group(&m[0], 1))?;
                Ok(Some(vec![Some(text)]))
            },
        ),
        rule(
            &[
                r"^leaq ([A-Za-z0-9_.$]+)\(%rip\), %rdi$".to_owned(),
                exact("call puts@PLT"),
            ],
            move |m| {
                let text = puts_texts.get(group(&m[0], 1)).ok_or_else(|| {
                    read_error(
                        "gas",
                        group(&m[0], 0),
                        "puts requires a read-only UTF-8 string",
                    )
                })?;
                Ok(Some(vec![
                    Some(Instruction::PrintText(text.clone())),
                    Some(Instruction::PrintNewline),
                ]))
            },
        ),
        fixed(
            &[exact("call print_newline")],
            vec![Instruction::PrintNewline],
        ),
        fixed(
            &[exact("xorl %eax, %eax"), exact("leave"), exact("ret")],
            vec![Instruction::ReturnNothing],
        ),
        fixed(
            &[exact("leave"), exact("ret")],
            vec![Instruction::ReturnNothing],
        ),
    ]);
    for count in (0..=6).rev() {
        let mut patterns: Vec<String> = REGISTERS[..count]
            .iter()
            .rev()
            .map(|register| exact(&format!("popq %{register}")))
            .collect();
        patterns.push(r"^call (\w+)$".into());
        rules.push(call_rule(patterns, count));
    }
    rules.push(rule(&[exact("pushq %rax")], |_| Ok(Some(vec![None]))));
    rules.splice(0..0, real_rules);
    rules
}

fn read_gas_function(
    item: AssemblyFunction,
    texts: &HashMap<String, String>,
    puts_texts: &HashMap<String, String>,
    error_reader: &ErrorTextReader,
) -> Result<Procedure> {
    let AssemblyFunction {
        name,
        comments,
        body,
    } = item;
    let (symbols, slots, first) = read_slots(&name, &body, "gas")?;
    let mut index = first;
    for line in ["pushq %rbp", "movq %rsp, %rbp"] {
        let found = body.get(index).map_or("", String::as_str);
        if found != line {
            return Err(read_error("gas", found, &format!("expected {line}")));
        }
        index += 1;
    }
    if body
        .get(index)
        .is_some_and(|line| pattern_regex(r"^subq \$\d+, %rsp$").is_match(line))
    {
        index += 1;
    }
    let argument = pattern_regex(r"^movq %(\w+), [\w.]+\(%rbp\)$");
    let mut parameter_count = 0;
    while let Some(found) = body.get(index).and_then(|line| argument.captures(line))
        && REGISTERS.get(parameter_count) == Some(&group(&found, 1))
    {
        parameter_count += 1;
        index += 1;
    }
    NativeAbi::Gas.read_stack_parameters(&body, &mut index, &mut parameter_count, &symbols);
    if name == "main" && body.get(index) == Some(&NativeAbi::Gas.entry()) {
        index += 1;
    }
    let mut instructions =
        crate::emission_map::cloned_source_lines(body.get(index..).unwrap_or_default());
    let (return_type, types) = machine_types(&mut instructions);
    let mut rules = error_reader.rules();
    rules.extend(gas_rules(&name, texts, puts_texts, &slots));
    let raw = read_instructions(&instructions, &rules, "gas")?;
    finish_function(Finished {
        name: &name,
        comments,
        symbols,
        parameter_count,
        raw,
        return_type,
        types,
        target: "gas",
        marker: "pushq %rax",
    })
}

/// Read x86-64 GNU as (AT&T) source written in the style of the gas writer.
pub fn read_gas(source: &str) -> Result<LoweredProgram> {
    let source = native_source(source, "gas");
    let lines = trimmed_lines(&source);
    let (comments, rest) = leading_comments(&lines, "#", r"^\.globl main$");
    let data = read_only_data(&lines, "#");
    let error_reader = NativeAbi::Gas.error_text_reader(&data, &lines);
    let puts_texts = c_strings(&data);
    let mut texts = puts_texts.clone();
    texts.extend(assembly_texts(&rest));
    let items = assembly_functions(&rest, "#", "gas")?
        .into_iter()
        .map(|item| read_gas_function(item, &texts, &puts_texts, &error_reader))
        .collect::<Result<Vec<_>>>()?;
    program(comments, items)
}

// ---------------------------------------------------------------------------
// AArch64 in GNU as
// ---------------------------------------------------------------------------

fn arm_rules<'a>(
    name: &'a str,
    texts: &'a HashMap<String, String>,
    slots: &'a HashMap<String, usize>,
) -> Vec<ReadRule<'a>> {
    let slot = slot_lookup(slots);
    let with_epilogue = |first: Vec<String>| {
        let mut patterns = first;
        patterns.extend(arm_epilogue());
        patterns
    };
    let operands = [
        arm_pop("x1"),
        arm_pop("x0"),
        exact("fmov d0, x0"),
        exact("fmov d1, x1"),
    ];
    let mut real_rules = vec![
        rule(
            &[r"(?i)^ldr x0, =(0x[0-9a-f]{16})$".to_owned(), arm_push()],
            |m| {
                Ok(Some(vec![Some(Instruction::PushReal(real_bits(group(
                    &m[0], 1,
                ))?))]))
            },
        ),
        fixed(
            &[
                arm_pop("x0"),
                exact("scvtf d0, x0"),
                exact("fmov x0, d0"),
                arm_push(),
            ],
            vec![Instruction::ToReal],
        ),
        fixed(
            &["ldr d0, [sp]", "fneg d0, d0", "str d0, [sp]"].map(exact),
            vec![Instruction::RealNegate],
        ),
        fixed(
            &[arm_pop("d0"), exact("bl ut_print_real")],
            vec![Instruction::PrintReal],
        ),
    ];
    let mut arithmetic = operands.to_vec();
    arithmetic.extend([
        r"^f(add|sub|mul|div) d0, d0, d1$".to_owned(),
        exact("fmov x0, d0"),
        arm_push(),
    ]);
    real_rules.push(rule(&arithmetic, |m| {
        Ok(Some(vec![Some(Instruction::RealArithmetic(
            real_arithmetic(group(&m[4], 1)),
        ))]))
    }));
    arithmetic[4] = exact("bl ut_real_remainder");
    real_rules.push(fixed(
        &arithmetic,
        vec![Instruction::RealArithmetic("remainder")],
    ));
    for (relation, when) in real_comparisons() {
        let mut lines = operands.to_vec();
        lines.extend([
            exact("fcmp d0, d1"),
            format!(r"^b\.{} \.L(\w+)$", arm_condition(relation, when)),
        ]);
        real_rules.push(rule(&lines, move |m| {
            Ok(local_label(group(&m[5], 1), name).map(|target| {
                vec![Some(Instruction::CompareRealJump(
                    relation,
                    target.into(),
                    when,
                ))]
            }))
        }));
    }
    let mut rules = NativeAbi::Arm64.rules(texts);
    rules.extend(vec![
        rule(&[r"^// ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(
            &[r"^(?:mov x0, #|ldr x0, =)(-?\d+)$".to_owned(), arm_push()],
            |m| {
                Ok(Some(vec![Some(Instruction::Push(integer(group(
                    &m[0], 1,
                ))?))]))
            },
        ),
        rule(
            &[r"^ldr x0, \[x29, #([\w.]+)\]$".to_owned(), arm_push()],
            move |m| Ok(Some(vec![Some(Instruction::Load(slot(group(&m[0], 1))?))])),
        ),
        rule(
            &[arm_pop("x0"), r"^str x0, \[x29, #([\w.]+)\]$".to_owned()],
            move |m| Ok(Some(vec![Some(Instruction::Store(slot(group(&m[1], 1))?))])),
        ),
        fixed(
            &with_epilogue(vec![arm_pop("x0")]),
            vec![Instruction::Return],
        ),
        fixed(
            &with_epilogue(vec![exact("mov x0, #0")]),
            vec![Instruction::ReturnNothing],
        ),
        fixed(&arm_epilogue(), vec![Instruction::ReturnNothing]),
        fixed(
            &[
                arm_pop("x1"),
                arm_pop("x0"),
                exact("bl new_array"),
                arm_push(),
            ],
            vec![Instruction::NewArray],
        ),
        fixed(&[exact("ldr x0, [sp]"), arm_push()], vec![Instruction::Dup]),
        fixed(
            &[
                arm_pop("x1"),
                arm_pop("x0"),
                exact("ldr x0, [x0, x1, lsl #3]"),
                arm_push(),
            ],
            vec![Instruction::ElementIndex, Instruction::LoadElement],
        ),
        fixed(
            &[
                arm_pop("x2"),
                arm_pop("x1"),
                arm_pop("x0"),
                exact("str x2, [x0, x1, lsl #3]"),
            ],
            vec![Instruction::StoreElement],
        ),
        fixed(
            &[arm_pop("x0"), exact("ldr x0, [x0, #-8]"), arm_push()],
            vec![Instruction::ArrayLength],
        ),
        fixed(&[exact("add sp, sp, #16")], vec![Instruction::Pop]),
    ]);
    for (lines, operation) in ARM_ARITHMETIC {
        let mut patterns = vec![arm_pop("x1"), arm_pop("x0")];
        patterns.extend(lines.iter().map(|line| exact(line)));
        patterns.push(arm_push());
        rules.push(fixed(&patterns, vec![Instruction::Arithmetic(operation)]));
    }
    rules.extend([
        rule(
            &[
                arm_pop("x1"),
                arm_pop("x0"),
                exact("cmp x0, x1"),
                r"^b\.(\w+) \.L(\w+)$".to_owned(),
            ],
            move |m| {
                let jump = arm_relation(group(&m[3], 1)).zip(local_label(group(&m[3], 2), name));
                Ok(jump.map(|(relation, label)| {
                    vec![Some(Instruction::CompareJump(relation, label.into()))]
                }))
            },
        ),
        fixed(
            &[
                exact("ldr x0, [sp]"),
                exact("neg x0, x0"),
                exact("str x0, [sp]"),
            ],
            vec![Instruction::Negate],
        ),
        label_rule(r"^\.L(\w+):$", name, Instruction::Label),
        label_rule(r"^b \.L(\w+)$", name, Instruction::Jump),
        rule(
            &[
                r"^adrp x0, ([$.A-Za-z_][$.\w]*)$".to_owned(),
                r"^add x0, x0, :lo12:([$.A-Za-z_][$.\w]*)$".to_owned(),
                exact("bl print_text"),
            ],
            move |m| {
                let symbol = group(&m[0], 1);
                if symbol != group(&m[1], 1) {
                    return Err(read_error(
                        "arm64",
                        group(&m[1], 0),
                        "expected the same text symbol in both relocations",
                    ));
                }
                let text = print_assembly_text("arm64", texts, group(&m[0], 0), symbol)?;
                Ok(Some(vec![Some(text)]))
            },
        ),
        fixed(
            &[exact("bl print_newline")],
            vec![Instruction::PrintNewline],
        ),
    ]);
    for count in (0..=8).rev() {
        let mut patterns: Vec<String> = (0..count)
            .map(|index| arm_pop(&format!("x{}", count - 1 - index)))
            .collect();
        patterns.push(r"^bl (\w+)$".into());
        rules.push(call_rule(patterns, count));
    }
    rules.push(rule(&[arm_push()], |_| Ok(Some(vec![None]))));
    rules.splice(0..0, real_rules);
    rules
}

fn read_arm64_main(
    body: &[String],
    framed: bool,
    puts_texts: &HashMap<String, String>,
    error_reader: &ErrorTextReader,
) -> Result<Vec<Option<Instruction>>> {
    let mut return_patterns = vec![ARM_ZERO_STATUS.to_owned()];
    if framed {
        return_patterns.push(exact(ARM_RESTORE_FRAME));
    }
    return_patterns.push(exact("ret"));
    let instructions = &body[if framed { 2 } else { 0 }..];
    let mut rules = if framed {
        error_reader.rules()
    } else {
        Vec::new()
    };
    rules.extend([
        fixed(&return_patterns, vec![Instruction::ReturnNothing]),
        rule(&[r"^// ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(
            &[
                r"^adrp x0, ([.A-Za-z_$][.A-Za-z0-9_$]*)$".to_owned(),
                r"^add x0, x0, :lo12:([.A-Za-z_$][.A-Za-z0-9_$]*)$".to_owned(),
                exact("bl puts"),
            ],
            |m| {
                let page = group(&m[0], 1);
                let text = puts_texts
                    .get(page)
                    .filter(|_| framed && page == group(&m[1], 1))
                    .ok_or_else(|| {
                        read_error(
                            "arm64",
                            group(&m[0], 0),
                            "puts requires a saved frame and matching read-only UTF-8 address",
                        )
                    })?;
                Ok(Some(vec![
                    Some(Instruction::PrintText(text.clone())),
                    Some(Instruction::PrintNewline),
                ]))
            },
        ),
    ]);
    let code = read_instructions(instructions, &rules, "arm64")?;
    let last = body.last().map_or("", String::as_str);
    if code.last() != Some(&Some(Instruction::ReturnNothing)) {
        return Err(read_error("arm64", last, "expected a zero-status return"));
    }
    if code[..code.len() - 1].contains(&Some(Instruction::ReturnNothing)) {
        return Err(read_error(
            "arm64",
            last,
            "multiple returns in a straight-line main",
        ));
    }
    Ok(code)
}

fn read_arm64_function(
    item: AssemblyFunction,
    texts: &HashMap<String, String>,
    puts_texts: &HashMap<String, String>,
    error_reader: &ErrorTextReader,
) -> Result<Procedure> {
    let AssemblyFunction {
        name,
        comments,
        body,
    } = item;
    let (symbols, slots, first) = read_slots(&name, &body, "arm64")?;
    let framed = body.first().is_some_and(|line| line == ARM_SAVE_FRAME)
        && body.get(1).is_some_and(|line| line == ARM_SET_FRAME);
    if name == "main"
        && (framed
            || body
                .first()
                .is_some_and(|line| pattern_regex(ARM_ZERO_STATUS).is_match(line)))
    {
        return finish_function(Finished {
            name: &name,
            comments,
            symbols,
            parameter_count: 0,
            raw: read_arm64_main(&body, framed, puts_texts, error_reader)?,
            return_type: String::new(),
            types: Vec::new(),
            target: "arm64",
            marker: "",
        });
    }
    let mut index = first;
    for pattern in [
        exact(ARM_SAVE_FRAME),
        r"^sub sp, sp, #\d+$".to_owned(),
        exact(ARM_SET_FRAME),
    ] {
        let found = body.get(index).map_or("", String::as_str);
        if !pattern_regex(&pattern).is_match(found) {
            return Err(read_error("arm64", found, &format!("expected /{pattern}/")));
        }
        index += 1;
    }
    let argument = pattern_regex(r"^str x(\d+), \[x29, #[\w.]+\]$");
    let mut parameter_count = 0;
    while let Some(found) = body.get(index).and_then(|line| argument.captures(line))
        && group(&found, 1) == parameter_count.to_string()
    {
        parameter_count += 1;
        index += 1;
    }
    NativeAbi::Arm64.read_stack_parameters(&body, &mut index, &mut parameter_count, &symbols);
    if name == "main" && body.get(index) == Some(&NativeAbi::Arm64.entry()) {
        index += 1;
    }
    let mut instructions =
        crate::emission_map::cloned_source_lines(body.get(index..).unwrap_or_default());
    let (return_type, types) = machine_types(&mut instructions);
    let mut rules = error_reader.rules();
    rules.extend(arm_rules(&name, texts, &slots));
    let raw = read_instructions(&instructions, &rules, "arm64")?;
    finish_function(Finished {
        name: &name,
        comments,
        symbols,
        parameter_count,
        raw,
        return_type,
        types,
        target: "arm64",
        marker: "str x0, [sp, #-16]!",
    })
}

/// Read AArch64 GNU as source written in the style of the arm64 writer.
pub fn read_arm64(source: &str) -> Result<LoweredProgram> {
    let source = native_source(source, "arm64");
    let lines = trimmed_lines(&source);
    let (comments, rest) = leading_comments(&lines, "//", r"^\.global main$");
    let data = read_only_data(&lines, "//");
    let error_reader = NativeAbi::Arm64.error_text_reader(&data, &lines);
    let read_only_texts = c_strings(&data);
    let mut texts = read_only_texts.clone();
    texts.extend(assembly_texts(&rest));
    let puts_definition =
        pattern_regex(r"^(?:puts\s*[:=]|\.(?:set|equ|equiv|eqv|weakref|comm|lcomm)\s+puts\s*,)");
    let puts_texts = if lines.iter().any(|line| puts_definition.is_match(line)) {
        HashMap::new()
    } else {
        read_only_texts
    };
    let items = assembly_functions(&rest, "//", "arm64")?
        .into_iter()
        .map(|item| read_arm64_function(item, &texts, &puts_texts, &error_reader))
        .collect::<Result<Vec<_>>>()?;
    program(comments, items)
}
