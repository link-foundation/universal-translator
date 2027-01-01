//! Reading of x86-64 assembly (NASM), CIL (ILAsm) and JVM bytecode (Jasmin)
//! back into the stack machine code described in [`super::lowering`]; the
//! GNU as, ARM64, LLVM IR and WebAssembly text readers live in modules of
//! their own. Each reader matches the instruction sequences that [`super::machine`] writes,
//! so any program the translator lowered (or a hand-written program in the
//! same style) can be lifted into the meta language again.
//!
//! A reader returns a [`LoweredProgram`] whose procedures carry their name,
//! parameter count, slot names, comments and code. Readers do not compute
//! stack depths, so `max_depth` is zero.

use std::collections::HashMap;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine::{CIL_EXIT, JVM_EXIT, jasmin_variable, jvm_parameter_layout};
use super::machine_managed_io::{CIL_ERROR_STREAM, ManagedAbi, cil_write_error};
use super::machine_native_io::{ErrorTextReader, NativeAbi, ReadOnlyData, c_strings};
use super::machine_reader_assembly::{read_arm64, read_gas};
use super::machine_reader_llvm::read_llvm;
use super::machine_reader_shared::{
    ReadRule, Result, fixed, group, integer, leading_comments, pattern_regex, procedure, program,
    read_error, read_instructions, resolve_results, rule, trimmed_lines, without_results,
};
use super::machine_reader_shared::{
    exact, float, machine_types, merge_slot_types, real_arithmetic, real_bits, real_comparisons,
    typed_procedure,
};
use super::machine_reader_wasm::read_wat;
use super::machine_reals::{native_source, opposite, x86_jump};
use super::machine_stack_arguments::REGISTERS;
use crate::emission_map::clone_source_line;
use crate::meta::GrammarError;

fn arithmetic(operation: &str) -> Option<&'static str> {
    Some(match operation {
        "add" | "ladd" => "add",
        "sub" | "lsub" => "subtract",
        "mul" | "lmul" => "multiply",
        "div" | "ldiv" => "divide",
        "rem" | "lrem" => "remainder",
        _ => return None,
    })
}

fn relation(jump: &str) -> Option<&'static str> {
    Some(match jump {
        "je" | "beq" | "ifeq" => "equal",
        "jne" | "bne.un" | "ifne" => "notEqual",
        "jl" | "blt" | "iflt" => "less",
        "jle" | "ble" | "ifle" => "lessOrEqual",
        "jg" | "bgt" | "ifgt" => "greater",
        "jge" | "bge" | "ifge" => "greaterOrEqual",
        _ => return None,
    })
}

// ---------------------------------------------------------------------------
// x86-64 NASM
// ---------------------------------------------------------------------------

fn nasm_texts(lines: &[String]) -> HashMap<String, String> {
    let declaration = pattern_regex(r"^(text_\d+): db (.*), 0$");
    let part = pattern_regex(r#""[^"]*"|\d+"#);
    let mut texts = HashMap::new();
    for line in lines {
        let Some(found) = declaration.captures(line) else {
            continue;
        };
        let mut bytes = Vec::new();
        for piece in part.find_iter(group(&found, 2)) {
            let piece = piece.as_str();
            if let Some(quoted) = piece.strip_prefix('"') {
                bytes.extend(quoted[..quoted.len() - 1].chars().map(|c| c as u32 as u8));
            } else {
                bytes.push(piece.parse::<u32>().unwrap_or(0) as u8);
            }
        }
        texts.insert(
            group(&found, 1).to_owned(),
            String::from_utf8_lossy(&bytes).into_owned(),
        );
    }
    texts
}

// Read byte fields whose exact bytes are known without evaluating directives.
// Backslashes are literal within single- and double-quoted NASM strings.
fn nasm_read_only_data(lines: &[String]) -> ReadOnlyData {
    let field = r#""[^"]*"|'[^']*'|0x[\dA-Fa-f]+|[0-9]+"#;
    let declaration = pattern_regex(&format!(
        r"^([A-Za-z_][\w.$]*): db ((?:{field})(?:\s*,\s*(?:{field}))*)$"
    ));
    let fields = pattern_regex(field);
    let mut strings = HashMap::new();
    let mut read_only = false;
    for line in lines {
        if line.starts_with("section ") {
            read_only = line == "section .rodata";
        }
        let Some(found) = declaration.captures(line).filter(|_| read_only) else {
            continue;
        };
        let mut bytes = Vec::new();
        let result = fields.find_iter(group(&found, 2)).try_for_each(|part| {
            let part = part.as_str();
            if part.starts_with(['"', '\'']) {
                bytes.extend_from_slice(&part.as_bytes()[1..part.len() - 1]);
            } else {
                bytes.push(match part.strip_prefix("0x") {
                    Some(hex) => u8::from_str_radix(hex, 16)?,
                    None => part.parse::<u8>()?,
                });
            }
            Ok::<(), std::num::ParseIntError>(())
        });
        if result.is_ok() {
            strings.insert(group(&found, 1).to_owned(), bytes);
        }
    }
    strings
}

const NASM_MAIN_RETURN: [&str; 3] = [r"^xor eax, eax$", r"^leave$", r"^ret$"];

fn read_plain_nasm_main(
    comments: Vec<String>,
    body: &[String],
    puts_texts: &HashMap<String, String>,
    error_reader: &ErrorTextReader,
) -> Result<Procedure> {
    let body: Vec<_> = body
        .iter()
        .filter(|line| !line.is_empty() && !line.starts_with(';'))
        .map(|line| clone_source_line(line))
        .collect();
    let [push, mov, body @ ..] = body.as_slice() else {
        return Err(read_error(
            "nasm",
            "main:",
            "expected a System V frame prologue",
        ));
    };
    if push != "push rbp" || mov != "mov rbp, rsp" {
        return Err(read_error(
            "nasm",
            push,
            "expected a System V frame prologue",
        ));
    }
    let mut rules = error_reader.rules();
    rules.extend([
        rule(
            &[r"^lea rdi, \[rel ([\w.$]+)\]$", r"^call puts wrt \.\.plt$"],
            |matches| {
                let text = puts_texts.get(group(&matches[0], 1)).ok_or_else(|| {
                    read_error(
                        "nasm",
                        group(&matches[0], 0),
                        "puts requires a read-only UTF-8 string",
                    )
                })?;
                Ok(Some(vec![
                    Some(Instruction::PrintText(text.clone())),
                    Some(Instruction::PrintNewline),
                ]))
            },
        ),
        fixed(&NASM_MAIN_RETURN, vec![Instruction::ReturnNothing]),
    ]);
    let code = without_results(read_instructions(body, &rules, "nasm")?);
    if code.is_empty()
        || code
            .iter()
            .position(|operation| *operation == Instruction::ReturnNothing)
            != Some(code.len() - 1)
    {
        return Err(read_error(
            "nasm",
            "main:",
            "expected a single successful return at the end of main",
        ));
    }
    Ok(procedure(
        "main".into(),
        0,
        Vec::new(),
        false,
        comments,
        code,
    ))
}

fn nasm_rules<'a>(
    texts: &'a HashMap<String, String>,
    slots: &'a HashMap<String, usize>,
) -> Vec<ReadRule<'a>> {
    let slot = move |name: &str| {
        slots
            .get(name)
            .copied()
            .ok_or_else(|| GrammarError::new(format!("Unknown stack slot \"{name}\"")))
    };
    let mut rules = NativeAbi::Nasm.rules(texts);
    rules.extend(vec![
        rule(&[r"^; ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(&[r"^push (-?\d+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Push(integer(group(
                &m[0], 1,
            ))?))]))
        }),
        rule(&[r"^mov rax, (-?\d+)$", r"^push rax$"], |m| {
            Ok(Some(vec![Some(Instruction::Push(integer(group(
                &m[0], 1,
            ))?))]))
        }),
        rule(&[r"^push %\$(\w+)$"], move |m| {
            Ok(Some(vec![Some(Instruction::Load(slot(group(&m[0], 1))?))]))
        }),
        rule(&[r"^pop rax$", r"^mov %\$(\w+), rax$"], move |m| {
            Ok(Some(vec![Some(Instruction::Store(slot(group(&m[1], 1))?))]))
        }),
        fixed(
            &[r"^pop rax$", r"^leave$", r"^ret$"],
            vec![Instruction::Return],
        ),
        // Arrays: new_array(length, fill) and the elements after the address.
        fixed(
            &[
                r"^pop rsi$",
                r"^pop rdi$",
                r"^call new_array$",
                r"^push rax$",
            ],
            vec![Instruction::NewArray],
        ),
        fixed(&[r"^push qword \[rsp\]$"], vec![Instruction::Dup]),
        fixed(
            &[
                r"^pop rcx$",
                r"^pop rax$",
                r"^push qword \[rax \+ rcx \* 8\]$",
            ],
            vec![Instruction::ElementIndex, Instruction::LoadElement],
        ),
        fixed(
            &[
                r"^pop rdx$",
                r"^pop rcx$",
                r"^pop rax$",
                r"^mov \[rax \+ rcx \* 8\], rdx$",
            ],
            vec![Instruction::StoreElement],
        ),
        fixed(
            &[r"^pop rax$", r"^push qword \[rax - 8\]$"],
            vec![Instruction::ArrayLength],
        ),
        fixed(&[r"^add rsp, 8$"], vec![Instruction::Pop]),
    ]);
    let operands = ["pop rcx", "pop rax", "movq xmm0, rax", "movq xmm1, rcx"];
    let result = ["movq rax, xmm0", "push rax"];
    let mut reals = vec![
        rule(&[r"(?i)^mov rax, (0x[0-9a-f]{16})$", r"^push rax$"], |m| {
            Ok(Some(vec![Some(Instruction::PushReal(real_bits(group(
                &m[0], 1,
            ))?))]))
        }),
        fixed(
            &["pop rax", "cvtsi2sd xmm0, rax", result[0], result[1]].map(exact),
            vec![Instruction::ToReal],
        ),
        fixed(
            &[exact("btc qword [rsp], 63")],
            vec![Instruction::RealNegate],
        ),
        fixed(
            &["pop rax", "movq xmm0, rax", "call ut_print_real"].map(exact),
            vec![Instruction::PrintReal],
        ),
    ];
    let mut arithmetic = operands.map(exact).to_vec();
    arithmetic.push(r"^(add|sub|mul|div)sd xmm0, xmm1$".into());
    arithmetic.extend(result.map(exact));
    reals.push(rule(&arithmetic, |m| {
        Ok(Some(vec![Some(Instruction::RealArithmetic(
            real_arithmetic(group(&m[4], 1)),
        ))]))
    }));
    let remainder = operands
        .into_iter()
        .chain([
            "mov r11, rsp",
            "and rsp, -16",
            "push r11",
            "sub rsp, 8",
            "call ut_real_remainder",
            "mov rsp, [rsp + 8]",
        ])
        .chain(result)
        .map(exact)
        .collect::<Vec<_>>();
    reals.push(fixed(
        &remainder,
        vec![Instruction::RealArithmetic("remainder")],
    ));
    for (relation, when) in real_comparisons() {
        let written = x86_jump(relation, "", when, false);
        let mut lines = operands.map(exact).to_vec();
        lines.push(exact("ucomisd xmm0, xmm1"));
        lines.extend(written[..written.len() - 1].iter().map(|line| exact(line)));
        lines.push(r"^jnz \.(\w+)$".into());
        reals.push(rule(&lines, move |m| {
            Ok(Some(vec![Some(Instruction::CompareRealJump(
                relation,
                group(m.last().expect("branch pattern"), 1).into(),
                when,
            ))]))
        }));
    }
    rules.splice(0..0, reals);
    let operations: [(&[&str], &'static str); 5] = [
        (&["add rax, rcx"], "add"),
        (&["sub rax, rcx"], "subtract"),
        (&["imul rax, rcx"], "multiply"),
        (&["cqo", "idiv rcx", "mov rax, rdx"], "remainder"),
        (&["cqo", "idiv rcx"], "divide"),
    ];
    for (lines, operation) in operations {
        let mut patterns = vec![r"^pop rcx$".to_owned(), r"^pop rax$".to_owned()];
        patterns.extend(lines.iter().map(|line| format!("^{line}$")));
        patterns.push(r"^push rax$".into());
        let patterns: Vec<&str> = patterns.iter().map(String::as_str).collect();
        rules.push(fixed(&patterns, vec![Instruction::Arithmetic(operation)]));
    }
    rules.extend([
        rule(
            &[
                r"^pop rcx$",
                r"^pop rax$",
                r"^cmp rax, rcx$",
                r"^(j\w+) \.(\w+)$",
            ],
            |m| {
                Ok(relation(group(&m[3], 1)).map(|relation| {
                    vec![Some(Instruction::CompareJump(
                        relation,
                        group(&m[3], 2).into(),
                    ))]
                }))
            },
        ),
        fixed(&[r"^neg qword \[rsp\]$"], vec![Instruction::Negate]),
        rule(&[r"^\.(\w+):$"], |m| {
            Ok(Some(vec![Some(Instruction::Label(group(&m[0], 1).into()))]))
        }),
        rule(&[r"^jmp \.(\w+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Jump(group(&m[0], 1).into()))]))
        }),
        rule(
            &[r"^lea rdi, \[([A-Za-z_][\w.$]*)\]$", r"^call print_text$"],
            move |m| {
                let text = texts.get(group(&m[0], 1)).ok_or_else(|| {
                    read_error(
                        "nasm",
                        group(&m[0], 0),
                        "print_text requires a defined UTF-8 string",
                    )
                })?;
                Ok(Some(vec![Some(Instruction::PrintText(text.clone()))]))
            },
        ),
        fixed(&[r"^call print_newline$"], vec![Instruction::PrintNewline]),
        fixed(&NASM_MAIN_RETURN, vec![Instruction::ReturnNothing]),
        fixed(&[r"^leave$", r"^ret$"], vec![Instruction::ReturnNothing]),
    ]);
    for count in (0..=6).rev() {
        let mut patterns: Vec<String> = REGISTERS[..count]
            .iter()
            .rev()
            .map(|register| format!("^pop {register}$"))
            .collect();
        patterns.push(r"^call (\w+)$".into());
        let patterns: Vec<&str> = patterns.iter().map(String::as_str).collect();
        rules.push(rule(&patterns, move |m| {
            let name = group(&m[count], 1);
            if matches!(name, "print_integer" | "print_text" | "print_newline") {
                return Ok((count == 1 && name == "print_integer")
                    .then(|| vec![Some(Instruction::PrintInteger)]));
            }
            Ok(Some(vec![Some(Instruction::Call(name.into(), count))]))
        }));
    }
    // "call f" followed by "push rax" keeps the result of f.
    rules.push(rule(&[r"^push rax$"], |_| Ok(Some(vec![None]))));
    rules
}

fn read_nasm_procedure(
    name: &str,
    comments: Vec<String>,
    lines: &[String],
    texts: &HashMap<String, String>,
    error_reader: &ErrorTextReader,
) -> Result<Procedure> {
    let mut slots: HashMap<String, usize> = HashMap::new();
    let mut slot_names = Vec::new();
    let mut index = 0;
    let expect = |index: &mut usize, pattern: &str| -> Result<Vec<String>> {
        let line = lines.get(*index).map_or("", String::as_str);
        let found = pattern_regex(pattern)
            .captures(line)
            .ok_or_else(|| read_error("nasm", line, &format!("expected /{pattern}/")))?;
        *index += 1;
        Ok(found
            .iter()
            .map(|part| part.map_or("", |part| part.as_str()).to_owned())
            .collect())
    };
    expect(&mut index, r"^%push \w+$")?;
    while lines
        .get(index)
        .is_some_and(|line| line.starts_with("%define"))
    {
        let found = expect(&mut index, r"^%define %\$(\w+) qword \[rbp - \d+\]$")?;
        slots.insert(found[1].clone(), slots.len());
        slot_names.push(found[1].clone());
    }
    expect(&mut index, r"^push rbp$")?;
    expect(&mut index, r"^mov rbp, rsp$")?;
    if lines
        .get(index)
        .is_some_and(|line| pattern_regex(r"^sub rsp, \d+$").is_match(line))
    {
        index += 1;
    }
    let argument = pattern_regex(r"^mov %\$\w+, (\w+)$");
    let mut parameter_count = 0;
    while let Some(found) = lines.get(index).and_then(|line| argument.captures(line))
        && REGISTERS.get(parameter_count) == Some(&group(&found, 1))
    {
        parameter_count += 1;
        index += 1;
    }
    NativeAbi::Nasm.read_stack_parameters(lines, &mut index, &mut parameter_count, &slot_names);
    if name == "main" && lines.get(index) == Some(&NativeAbi::Nasm.entry()) {
        index += 1;
    }
    let end = lines
        .iter()
        .rposition(|line| line == "%pop")
        .unwrap_or(lines.len());
    let mut body =
        crate::emission_map::cloned_source_lines(lines.get(index..end).unwrap_or_default());
    let (return_type, types) = machine_types(&mut body);
    let mut rules = error_reader.rules();
    rules.extend(nasm_rules(texts, &slots));
    let raw = read_instructions(&body, &rules, "nasm")?;
    // "call f; push rax" is a call whose result stays on the stack. A call
    // without "push rax" is a call to a procedure that returns nothing.
    let code = resolve_results(raw, "nasm", "push rax")?;
    let returns = code.contains(&Instruction::Return);
    Ok(typed_procedure(
        procedure(
            name.to_owned(),
            parameter_count,
            slot_names,
            returns,
            comments,
            code,
        ),
        return_type,
        types,
    ))
}

/// Read stack-machine NASM source or a standalone SysV entry with direct output.
pub fn read_nasm(source: &str) -> Result<LoweredProgram> {
    let source = native_source(source, "nasm");
    let lines = trimmed_lines(&source);
    let (comments, rest) = leading_comments(
        &lines,
        ";",
        r"^(?:default rel|global main|extern (?:puts|ut_host_print_error_text)|section \.(?:text|rodata))$",
    );
    let data = nasm_read_only_data(&lines);
    let error_reader = NativeAbi::Nasm.error_text_reader(&data, &lines);
    let c_strings = c_strings(&data);
    let puts_texts = if lines.iter().any(|line| line == "extern puts") {
        c_strings.clone()
    } else {
        HashMap::new()
    };
    let mut texts = c_strings;
    texts.extend(nasm_texts(&rest));
    let start = rest.iter().position(|line| line == "section .text");
    let text = &rest[start.map_or(0, |position| position + 1)..];
    let label = pattern_regex(r"^(\w+):$");
    let boundary = pattern_regex(r"^(?:section |[A-Za-z_][\w.$]*:)");
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    let mut in_text = start.is_some();
    let exported_main = rest.iter().any(|line| line == "global main");
    while index < text.len() {
        let line = &text[index];
        if line.starts_with("section ") {
            in_text = line == "section .text";
        }
        if let Some(comment) = line.strip_prefix(';') {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                comment.strip_prefix(' ').unwrap_or(comment).to_owned()
            }));
        } else if let Some(found) = label.captures(line)
            && text
                .get(index + 1)
                .is_some_and(|next| next.starts_with("%push"))
        {
            let end = text[index..]
                .iter()
                .position(|line| line == "%pop")
                .map(|offset| index + offset)
                .ok_or_else(|| read_error("nasm", line, "no %pop for the function"))?;
            items.push(read_nasm_procedure(
                group(&found, 1),
                std::mem::take(&mut pending),
                &text[index + 1..=end],
                &texts,
                &error_reader,
            )?);
            index = end;
        } else if line == "main:" && in_text && exported_main {
            let end = text[index + 1..]
                .iter()
                .position(|entry| boundary.is_match(entry))
                .map_or(text.len(), |offset| index + 1 + offset);
            items.push(read_plain_nasm_main(
                std::mem::take(&mut pending),
                &text[index + 1..end],
                &puts_texts,
                &error_reader,
            )?);
            index = end - 1;
        } else if !line.is_empty() {
            pending.clear();
        }
        index += 1;
    }
    program(comments, items)
}

// ---------------------------------------------------------------------------
// CIL (ILAsm)
// ---------------------------------------------------------------------------

fn cil_string(literal: &str) -> String {
    let bytes = pattern_regex(r"^bytearray \(([0-9a-f ]*)\)$");
    if let Some(found) = bytes.captures(literal) {
        let values: Vec<u16> = group(&found, 1)
            .split(' ')
            .map(|byte| u16::from_str_radix(byte, 16).unwrap_or(0))
            .collect();
        let units: Vec<u16> = values
            .chunks(2)
            .map(|pair| pair[0] | (pair.get(1).copied().unwrap_or(0) << 8))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    managed_string(literal, false)
}

fn cil_rules<'a>(parameter_count: usize, returns: bool, entry: bool) -> Vec<ReadRule<'a>> {
    let access = move |kind: &str, index: &str| {
        let index = index.parse::<usize>().unwrap_or(0);
        if kind.ends_with("arg") {
            index
        } else {
            parameter_count + index
        }
    };
    let console = r"call void \[System\.Console\]System\.Console::";
    let write_integer = format!(r"^{console}Write\(int64\)$");
    let write_integer_line = format!(r"^{console}WriteLine\(int64\)$");
    let write_text = format!(r"^{console}Write\(string\)$");
    let write_line = format!(r"^{console}WriteLine\(\)$");
    let write_text_line = format!(r"^{console}WriteLine\(string\)$");
    let load_text = r#"^ldstr ("(?:[^"\\]|\\["\\nrt])*"|bytearray \((?:[0-9a-f]{2} [0-9a-f]{2} )*[0-9a-f]{2} [0-9a-f]{2}\))$"#;
    let mut rules = ManagedAbi::Cil.rules(cil_string);
    if entry {
        rules.push(fixed(&CIL_EXIT.map(exact), vec![Instruction::Return]));
    }
    rules.extend(["Write", "WriteLine"].map(|method| {
        rule(
            &[
                exact(CIL_ERROR_STREAM),
                load_text.to_owned(),
                exact(&cil_write_error(method)),
            ],
            move |m| {
                let mut value = cil_string(group(&m[1], 1));
                if method == "WriteLine" {
                    value.push('\n');
                }
                Ok(Some(vec![Some(Instruction::PrintErrorText(value))]))
            },
        )
    }));
    rules.extend(vec![
        rule(&[r"^ldc\.r8 (\S+)$"], |m| {
            Ok(Some(vec![Some(Instruction::PushReal(float(group(
                &m[0], 1,
            ))?))]))
        }),
        fixed(&[exact("conv.r8")], vec![Instruction::ToReal]),
        fixed(&[exact("ldelem.r8")], vec![Instruction::LoadRealElement]),
        fixed(&[exact("stelem.r8")], vec![Instruction::StoreRealElement]),
        fixed(
            &[exact(
                "call float64[] Program::NewRealArray(int64, float64)",
            )],
            vec![Instruction::NewRealArray],
        ),
        fixed(
            &[exact("call void Program::PrintReal(float64)")],
            vec![Instruction::PrintReal],
        ),
        rule(&[r"^(blt|ble|bgt|bge)\.un (\w+)$"], |m| {
            let comparison = relation(group(&m[0], 1)).expect("matched branch");
            Ok(Some(vec![Some(Instruction::CompareRealJump(
                opposite(comparison),
                group(&m[0], 2).into(),
                false,
            ))]))
        }),
        rule(&[r"^// ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(&[r"^ldc\.i8 (-?\d+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Push(integer(group(
                &m[0], 1,
            ))?))]))
        }),
        rule(&[r"^(ldarg|ldloc) (\d+)$"], move |m| {
            let slot = access(group(&m[0], 1), group(&m[0], 2));
            Ok(Some(vec![Some(Instruction::Load(slot))]))
        }),
        rule(&[r"^(starg|stloc) (\d+)$"], move |m| {
            let slot = access(group(&m[0], 1), group(&m[0], 2));
            Ok(Some(vec![Some(Instruction::Store(slot))]))
        }),
        fixed(&[r"^pop$"], vec![Instruction::Pop]),
        fixed(&[r"^dup$"], vec![Instruction::Dup]),
        fixed(&[r"^conv\.ovf\.i$"], vec![Instruction::ElementIndex]),
        fixed(&[r"^ldelem\.i8$"], vec![Instruction::LoadElement]),
        fixed(&[r"^stelem\.i8$"], vec![Instruction::StoreElement]),
        fixed(&[r"^ldlen$", r"^conv\.i8$"], vec![Instruction::ArrayLength]),
        fixed(
            &[r"^call int64\[\] Program::NewArray\(int64, int64\)$"],
            vec![Instruction::NewArray],
        ),
        rule(&[r"^(add|sub|mul|div|rem)$"], |m| {
            Ok(arithmetic(group(&m[0], 1))
                .map(|operation| vec![Some(Instruction::Arithmetic(operation))]))
        }),
        fixed(&[r"^neg$"], vec![Instruction::Negate]),
        rule(&[r"^(\w+):$"], |m| {
            Ok(Some(vec![Some(Instruction::Label(group(&m[0], 1).into()))]))
        }),
        rule(&[r"^br (\w+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Jump(group(&m[0], 1).into()))]))
        }),
        rule(&[r"^(beq|bne\.un|blt|ble|bgt|bge) (\w+)$"], |m| {
            Ok(relation(group(&m[0], 1)).map(|relation| {
                vec![Some(Instruction::CompareJump(
                    relation,
                    group(&m[0], 2).into(),
                ))]
            }))
        }),
        fixed(&[&write_integer], vec![Instruction::PrintInteger]),
        fixed(
            &[&write_integer_line],
            vec![Instruction::PrintInteger, Instruction::PrintNewline],
        ),
        rule(&[r"^ldstr (.*)$", &write_text], |m| {
            Ok(Some(vec![Some(Instruction::PrintText(cil_string(group(
                &m[0], 1,
            ))))]))
        }),
        rule(&[load_text, &write_text_line], |m| {
            Ok(Some(vec![
                Some(Instruction::PrintText(cil_string(group(&m[0], 1)))),
                Some(Instruction::PrintNewline),
            ]))
        }),
        fixed(&[&write_line], vec![Instruction::PrintNewline]),
        rule(
            &[r"^call (?:(?:int64|float64)(?:\[\])?|void) Program::(\w+|'\w+')\(([^)]*)\)$"],
            |m| {
                let parameters = group(&m[0], 2);
                let count = if parameters.is_empty() {
                    0
                } else {
                    parameters.split(',').count()
                };
                Ok(Some(vec![Some(Instruction::Call(
                    group(&m[0], 1).trim_matches('\'').into(),
                    count,
                ))]))
            },
        ),
        fixed(
            &[r"^ret$"],
            vec![if returns {
                Instruction::Return
            } else {
                Instruction::ReturnNothing
            }],
        ),
    ]);
    rules
}

/// The second word of each comma separated "type name" item.
fn declared_names(list: &str) -> Vec<String> {
    list.split(',')
        .map(|item| {
            item.trim()
                .split(' ')
                .nth(1)
                .unwrap_or_default()
                .trim_matches('\'')
                .to_owned()
        })
        .collect()
}

fn cil_type(spelling: &str) -> String {
    match spelling {
        "float64" => "real",
        "float64[]" => "array<real>",
        "int64[]" => "array",
        _ => "integer",
    }
    .to_owned()
}

fn cil_types(list: &str) -> impl Iterator<Item = String> + '_ {
    list.split(',')
        .filter(|item| !item.is_empty())
        .map(|item| cil_type(item.split_whitespace().next().unwrap_or_default()))
}

// The managed writers anchor trailing join labels with a synthetic trap.
fn remove_join_trap(body: &mut Vec<String>, load: &str, raise: &str, marker: &str) {
    if let [.., label, first, second, last] = body.as_slice()
        && label.ends_with(':')
        && first == load
        && second == raise
        && last == marker
    {
        body.truncate(body.len() - 3);
    }
}

/// Read ILAsm source written in the style of the CIL writer.
pub fn read_cil(source: &str) -> Result<LoweredProgram> {
    let lines = trimmed_lines(source);
    let (comments, rest) = leading_comments(&lines, "//", r"^\.assembly");
    let header = pattern_regex(
        r"^\.method public static ((?:int64|float64)(?:\[\])?|void) (\w+|'\w+')\(([^)]*)\) cil managed$",
    );
    let directive = pattern_regex(r"^\.(entrypoint|maxstack)");
    let locals_line = pattern_regex(r"^\.locals init \((.*)\)$");
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    while index < rest.len() {
        let line = &rest[index];
        if let Some(comment) = line.strip_prefix("//") {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                comment.strip_prefix(' ').unwrap_or(comment).to_owned()
            }));
            index += 1;
            continue;
        }
        let Some(found) = header.captures(line) else {
            pending.clear();
            index += 1;
            continue;
        };
        let returns = group(&found, 1) != "void";
        let method_name = group(&found, 2).trim_matches('\'');
        let parameter_list = group(&found, 3);
        let host_entry = method_name == "Main" && parameter_list == "string[] args";
        let parameters = if parameter_list.is_empty() || host_entry {
            Vec::new()
        } else {
            declared_names(parameter_list)
        };
        let end = rest[index..]
            .iter()
            .position(|line| line == "}")
            .map_or(rest.len(), |offset| index + offset);
        let method_body = rest.get(index + 2..end).unwrap_or_default();
        let mut body: Vec<String> = method_body
            .iter()
            .filter(|item| !directive.is_match(item))
            .map(|line| clone_source_line(line))
            .collect();
        let (return_type, types) = machine_types(&mut body);
        remove_join_trap(&mut body, "ldnull", "throw", "// @join-trap");
        let mut slot_names = parameters.clone();
        let mut slot_types = if host_entry {
            Vec::new()
        } else {
            cil_types(parameter_list).collect::<Vec<_>>()
        };
        if body.first().is_some_and(|line| line.starts_with(".locals")) {
            let first = body.remove(0);
            let list = locals_line
                .captures(&first)
                .map(|found| group(&found, 1).to_owned())
                .ok_or_else(|| read_error("cil", &first, "unknown locals"))?;
            slot_names.extend(declared_names(&list));
            slot_types.extend(cil_types(&list));
        }
        if host_entry && body.starts_with(&ManagedAbi::Cil.entry()) {
            body.drain(..2);
        }
        let entry = !returns
            && method_name == "Main"
            && parameters.is_empty()
            && method_body.iter().any(|line| line == ".entrypoint");
        let code = read_instructions(&body, &cil_rules(parameters.len(), returns, entry), "cil")?;
        items.push(typed_procedure(
            procedure(
                if method_name == "Main" {
                    "main".into()
                } else {
                    method_name.into()
                },
                parameters.len(),
                slot_names,
                returns,
                std::mem::take(&mut pending),
                without_results(code),
            ),
            if return_type.is_empty() {
                cil_type(group(&found, 1))
            } else {
                return_type
            },
            merge_slot_types(slot_types, types),
        ));
        index = end + 1;
    }
    program(comments, items)
}

// ---------------------------------------------------------------------------
// JVM bytecode (Jasmin)
// ---------------------------------------------------------------------------

fn jvm_string(literal: &str) -> String {
    managed_string(literal, true)
}

fn managed_string(literal: &str, unicode_escapes: bool) -> String {
    let inner: Vec<char> = literal
        .get(1..literal.len().saturating_sub(1))
        .unwrap_or_default()
        .chars()
        .collect();
    let mut units: Vec<u16> = Vec::new();
    let mut index = 0;
    while index < inner.len() {
        let character = inner[index];
        if character == '\\' {
            let code: String = inner.iter().skip(index + 2).take(4).collect();
            if unicode_escapes
                && inner.get(index + 1) == Some(&'u')
                && code.len() == 4
                && code.chars().all(|c| c.is_ascii_hexdigit())
            {
                units.push(u16::from_str_radix(&code, 16).unwrap_or(0));
                index += 6;
                continue;
            }
            if let Some(escaped @ ('"' | '\\' | 'n' | 'r' | 't')) = inner.get(index + 1) {
                let decoded = match escaped {
                    'n' => '\n',
                    'r' => '\r',
                    't' => '\t',
                    _ => *escaped,
                };
                units.push(decoded as u16);
                index += 2;
                continue;
            }
        }
        let mut buffer = [0u16; 2];
        units.extend_from_slice(character.encode_utf16(&mut buffer));
        index += 1;
    }
    String::from_utf16_lossy(&units)
}

fn jvm_rules<'a>(
    slot_of: impl Fn(&str) -> Result<usize> + Copy + 'a,
    entry: bool,
) -> Vec<ReadRule<'a>> {
    let out = r"^getstatic java/lang/System/out Ljava/io/PrintStream;$";
    let stream = r"^getstatic java/lang/System/(out|err) Ljava/io/PrintStream;$";
    let print_long = r"^invokevirtual java/io/PrintStream/print(ln)?\(J\)V$";
    let integer_output = |newline: bool| {
        [Instruction::PrintInteger]
            .into_iter()
            .chain(newline.then_some(Instruction::PrintNewline))
            .map(Some)
    };
    let mut rules = ManagedAbi::Jvm.rules(jvm_string);
    if entry {
        rules.push(fixed(&JVM_EXIT.map(exact), vec![Instruction::Return]));
    }
    rules.extend(vec![
        rule(&[r"(?i)^ldc2_w (-?\d+\.\d+(?:e[+-]?\d+)?)$"], |m| {
            Ok(Some(vec![Some(Instruction::PushReal(float(group(
                &m[0], 1,
            ))?))]))
        }),
        fixed(&[exact("l2d")], vec![Instruction::ToReal]),
        fixed(&[exact("daload")], vec![Instruction::LoadRealElement]),
        fixed(&[exact("dastore")], vec![Instruction::StoreRealElement]),
        fixed(
            &[exact("invokestatic Program/newRealArray(JD)[D")],
            vec![Instruction::NewRealArray],
        ),
        fixed(
            &[exact("invokestatic Program/printReal(D)V")],
            vec![Instruction::PrintReal],
        ),
        rule(&[r"^d(add|sub|mul|div|rem)$"], |m| {
            Ok(Some(vec![Some(Instruction::RealArithmetic(
                real_arithmetic(group(&m[0], 1)),
            ))]))
        }),
        fixed(&[exact("dneg")], vec![Instruction::RealNegate]),
        rule(&[r"^(dcmpg|dcmpl)$", r"^(if\w+) (\w+)$"], |m| {
            let jump = group(&m[1], 1);
            let invert = matches!(
                (group(&m[0], 1), jump),
                ("dcmpg", "ifgt" | "ifge") | ("dcmpl", "iflt" | "ifle")
            );
            Ok(relation(jump).map(|comparison| {
                vec![Some(Instruction::CompareRealJump(
                    if invert {
                        opposite(comparison)
                    } else {
                        comparison
                    },
                    group(&m[1], 2).into(),
                    !invert,
                ))]
            }))
        }),
        rule(&[r"^; ?(.*)$"], |m| {
            Ok(Some(vec![Some(Instruction::Comment(
                group(&m[0], 1).into(),
            ))]))
        }),
        rule(&[r"^ldc2_w (-?\d+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Push(integer(group(
                &m[0], 1,
            ))?))]))
        }),
        fixed(&[r"^lconst_0$"], vec![Instruction::Push(0.0)]),
        fixed(&[r"^lconst_1$"], vec![Instruction::Push(1.0)]),
        rule(&[r"^[lad]load (\d+)$"], move |m| {
            Ok(Some(vec![Some(Instruction::Load(slot_of(group(
                &m[0], 1,
            ))?))]))
        }),
        rule(&[r"^[lad]store (\d+)$"], move |m| {
            Ok(Some(vec![Some(Instruction::Store(slot_of(group(
                &m[0], 1,
            ))?))]))
        }),
        fixed(&[r"^dup$"], vec![Instruction::Dup]),
        fixed(&[r"^l2i$"], vec![Instruction::ElementIndex]),
        fixed(&[r"^laload$"], vec![Instruction::LoadElement]),
        fixed(&[r"^lastore$"], vec![Instruction::StoreElement]),
        fixed(
            &[r"^arraylength$", r"^i2l$"],
            vec![Instruction::ArrayLength],
        ),
        fixed(
            &[r"^invokestatic Program/newArray\(JJ\)\[J$"],
            vec![Instruction::NewArray],
        ),
        fixed(&[r"^pop2$"], vec![Instruction::Pop]),
        fixed(&[r"^pop$"], vec![Instruction::PopArray]),
        rule(&[r"^(ladd|lsub|lmul|ldiv|lrem)$"], |m| {
            Ok(arithmetic(group(&m[0], 1))
                .map(|operation| vec![Some(Instruction::Arithmetic(operation))]))
        }),
        fixed(&[r"^lneg$"], vec![Instruction::Negate]),
        rule(&[r"^(\w+):$"], |m| {
            Ok(Some(vec![Some(Instruction::Label(group(&m[0], 1).into()))]))
        }),
        rule(&[r"^goto (\w+)$"], |m| {
            Ok(Some(vec![Some(Instruction::Jump(group(&m[0], 1).into()))]))
        }),
        rule(&[r"^lcmp$", r"^(if\w+) (\w+)$"], |m| {
            Ok(relation(group(&m[1], 1)).map(|relation| {
                vec![Some(Instruction::CompareJump(
                    relation,
                    group(&m[1], 2).into(),
                ))]
            }))
        }),
        rule(
            &[r"^invokestatic Program/(\w+)\(((?:\[?[JD])*)\)(?:\[?[JD]|V)$"],
            |m| {
                Ok(Some(vec![Some(Instruction::Call(
                    group(&m[0], 1).into(),
                    group(&m[0], 2)
                        .chars()
                        .filter(|ch| matches!(ch, 'D' | 'J'))
                        .count(),
                ))]))
            },
        ),
        fixed(&[r"^[ald]return$"], vec![Instruction::Return]),
        fixed(&[r"^return$"], vec![Instruction::ReturnNothing]),
        rule(&[out, r"^dup_x2$", r"^pop$", print_long], move |m| {
            Ok(Some(integer_output(m[3].get(1).is_some()).collect()))
        }),
        rule(&[out, r"^lload (\d+)$", print_long], move |m| {
            let mut code = vec![Some(Instruction::Load(slot_of(group(&m[1], 1))?))];
            code.extend(integer_output(m[2].get(1).is_some()));
            Ok(Some(code))
        }),
        rule(
            &[
                stream,
                r#"^ldc(?:_w)? (".*")$"#,
                r"^invokevirtual java/io/PrintStream/(print|println)\(Ljava/lang/String;\)V$",
            ],
            |m| {
                let mut text = jvm_string(group(&m[1], 1));
                let newline = group(&m[2], 1) == "println";
                if group(&m[0], 1) == "err" {
                    if newline {
                        text.push('\n');
                    }
                    return Ok(Some(vec![Some(Instruction::PrintErrorText(text))]));
                }
                let mut code = vec![Some(Instruction::PrintText(text))];
                if newline {
                    code.push(Some(Instruction::PrintNewline));
                }
                Ok(Some(code))
            },
        ),
        rule(
            &[stream, r"^invokevirtual java/io/PrintStream/println\(\)V$"],
            |m| {
                Ok(Some(vec![Some(if group(&m[0], 1) == "err" {
                    Instruction::PrintErrorText("\n".into())
                } else {
                    Instruction::PrintNewline
                })]))
            },
        ),
    ]);
    rules
}

fn jvm_meta_type(spelling: &str) -> String {
    match spelling {
        "D" => "real",
        "[D" => "array<real>",
        "[J" => "array",
        _ => "integer",
    }
    .to_owned()
}

/// Propagate possibly uninitialized locals until a store clears the bit.
/// Visit each (instruction, local) at most once, in groups of 32 to
/// bound temporary memory even for methods with many local variables.
fn require_jvm_stores(code: &[Instruction], parameters: usize, header: &str) -> Result<()> {
    let mut labels = HashMap::new();
    let mut groups = HashMap::new();
    for (pc, op) in code.iter().enumerate() {
        match op {
            Instruction::Label(name) => {
                labels.insert(name, pc);
            }
            Instruction::Load(slot) if *slot >= parameters => {
                *groups.entry(slot / 32).or_insert(0_u32) |= 1 << (slot % 32);
            }
            _ => {}
        }
    }
    for (group, mask) in groups {
        let mut seen = vec![0_u32; code.len()];
        let mut work = vec![(0, mask)];
        while let Some((pc, pending)) = work.pop() {
            let Some(op) = code.get(pc) else {
                continue;
            };
            let mut unset = pending & !seen[pc];
            if unset == 0 {
                continue;
            }
            seen[pc] |= unset;
            match op {
                Instruction::Load(slot)
                    if slot / 32 == group && (unset & (1 << (slot % 32))) != 0 =>
                {
                    return Err(read_error(
                        "jvm",
                        header,
                        &format!("uninitialized local {slot}"),
                    ));
                }
                Instruction::Store(slot) if slot / 32 == group => unset &= !(1 << (slot % 32)),
                Instruction::Jump(name)
                | Instruction::CompareJump(_, name)
                | Instruction::CompareRealJump(_, name, _) => {
                    if let Some(&target) = labels.get(name) {
                        work.push((target, unset));
                    }
                    if matches!(op, Instruction::Jump(_)) {
                        continue;
                    }
                }
                Instruction::Return | Instruction::ReturnNothing | Instruction::Trap => continue,
                _ => {}
            }
            work.push((pc + 1, unset));
        }
    }
    Ok(())
}

/// Read Jasmin source written in the style of the JVM writer.
pub fn read_jvm(source: &str) -> Result<LoweredProgram> {
    let lines = trimmed_lines(source);
    let (comments, rest) = leading_comments(&lines, ";", r"^\.class");
    let header = pattern_regex(r"^\.method public static (\w+)\(([^)]*)\)(\[?[JD]|V)$");
    let variable = pattern_regex(r"^\.var (\d+) is (\w+) (\[?[JD])$");
    let parameter_type = pattern_regex(r"\[?[JD]");
    let local_access = pattern_regex(r"^[lad](?:load|store) (\d+)$");
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    while index < rest.len() {
        let line = &rest[index];
        if let Some(comment) = line.strip_prefix(';') {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                comment.strip_prefix(' ').unwrap_or(comment).to_owned()
            }));
            index += 1;
            continue;
        }
        let Some(found) = header.captures(line) else {
            pending.clear();
            index += 1;
            continue;
        };
        let method_name = group(&found, 1);
        let is_main = method_name == "main";
        let parameters: Vec<_> = parameter_type
            .find_iter(if is_main { "" } else { group(&found, 2) })
            .map(|part| part.as_str())
            .collect();
        let (mut indices, locals_base) =
            jvm_parameter_layout(parameters.iter().copied(), usize::from(is_main));
        let Some(offset) = rest[index..].iter().position(|line| line == ".end method") else {
            return Err(read_error("jvm", line, "no .end method for the function"));
        };
        let end = index + offset;
        let mut body: Vec<String> = rest
            .get(index + 1..end)
            .unwrap_or_default()
            .iter()
            .filter(|item| !item.starts_with(".limit"))
            .map(|line| clone_source_line(line))
            .collect();
        let (return_type, declared_types) = machine_types(&mut body);
        remove_join_trap(&mut body, "aconst_null", "athrow", "; @join-trap");
        let parse_slot = |number: &str| {
            number
                .parse::<usize>()
                .map_err(|_| read_error("jvm", line, &format!("invalid local slot {number}")))
        };
        let mut variables = Vec::new();
        while body.first().is_some_and(|line| line.starts_with(".var")) {
            let first = body.remove(0);
            let declared = variable
                .captures(&first)
                .ok_or_else(|| read_error("jvm", &first, "unknown variable"))?;
            variables.push((
                parse_slot(group(&declared, 1))?,
                jasmin_variable(group(&declared, 2)).to_owned(),
                jvm_meta_type(group(&declared, 3)),
            ));
        }
        if is_main && body.starts_with(&ManagedAbi::Jvm.entry()) {
            body.drain(..2);
        }
        // Independent methods can pack reference locals or leave gaps.
        let mut locals: Vec<_> = variables.iter().map(|(index, _, _)| *index).collect();
        for captures in body.iter().filter_map(|line| local_access.captures(line)) {
            locals.push(parse_slot(group(&captures, 1))?);
        }
        locals.retain(|index| *index >= locals_base);
        locals.sort_unstable();
        locals.dedup();
        indices.extend(locals);
        let logical_slot = |number| {
            indices
                .binary_search(&number)
                .map_err(|_| read_error("jvm", line, &format!("invalid local slot {number}")))
        };
        let slot_of = |number: &str| logical_slot(parse_slot(number)?);
        let mut named = vec![String::new(); indices.len()];
        let mut types: Vec<_> = parameters.iter().map(|kind| jvm_meta_type(kind)).collect();
        types.resize(indices.len(), String::new());
        for (index, name, kind) in variables {
            let slot = logical_slot(index)?;
            named[slot] = name;
            types[slot] = kind;
        }
        let code = without_results(read_instructions(
            &body,
            &jvm_rules(
                slot_of,
                is_main && group(&found, 2) == "[Ljava/lang/String;" && group(&found, 3) == "V",
            ),
            "jvm",
        )?);
        require_jvm_stores(&code, parameters.len(), line)?;
        items.push(typed_procedure(
            procedure(
                method_name.into(),
                parameters.len(),
                named,
                group(&found, 3) != "V",
                std::mem::take(&mut pending),
                code,
            ),
            if return_type.is_empty() {
                jvm_meta_type(group(&found, 3))
            } else {
                return_type
            },
            merge_slot_types(types, declared_types),
        ));
        index = end + 1;
    }
    program(comments, items)
}

/// Read machine code of a machine target.
pub fn read_machine(source: &str, target: &str) -> Result<LoweredProgram> {
    match target {
        "nasm" => read_nasm(source),
        "cil" => read_cil(source),
        "jvm" => read_jvm(source),
        "gas" => read_gas(source),
        "arm64" => read_arm64(source),
        "llvm" => read_llvm(source),
        "wat" => read_wat(source),
        other => Err(GrammarError::new(format!(
            "The grammar translator does not read \"{other}\" machine code"
        ))),
    }
}
