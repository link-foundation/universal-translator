//! Disassemble the packed long, double and array ABI used by typed Jasmin programs.
//! The discarded string only supplies source sorts for erased JVM types.
//! Verify the actual code, layout and calls before lifting with the text reader.
use super::super::machine_reader::read_jvm;
use super::super::machine_reals::real_literal;
use super::{
    Constant, Kind, LoweredProgram, MAX_BYTES, MAX_SAFE_INTEGER, Pool, Reader, Result,
    local_operation,
};
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::LazyLock,
};

pub(super) const PREFIX: &str = "ut.types/1 ";
static ABI: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/jvm-typed.json"))
        .expect("typed JVM ABI")
});
const MAIN: &str = "([Ljava/lang/String;)V";

fn word(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
}
fn width(s: &str) -> usize {
    s.bytes()
        .map(|b| if matches!(b, b'J' | b'D') { 2 } else { 1 })
        .sum()
}
// A and R denote references to long[] and double[] respectively.
fn descriptor_kind(desc: &str) -> Option<&'static str> {
    match desc {
        "J" => Some("J"),
        "D" => Some("D"),
        "[J" => Some("A"),
        "[D" => Some("R"),
        _ => None,
    }
}
fn signature(r: &Reader<'_>, desc: &str) -> Result<(String, &'static str)> {
    let Some((mut args, result)) = desc.strip_prefix('(').and_then(|d| d.split_once(')')) else {
        return Err(r.error("invalid typed descriptor"));
    };
    let result = descriptor_kind(result).ok_or_else(|| r.error("invalid typed result"))?;
    let mut inputs = String::new();
    while !args.is_empty() {
        let end = if args.starts_with('[') { 2 } else { 1 };
        let ty = args
            .get(..end)
            .and_then(descriptor_kind)
            .ok_or_else(|| r.error("invalid typed parameter"))?;
        inputs.push_str(ty);
        args = &args[end..];
        r.expect(inputs.len() <= 255, "too many typed parameters")?;
    }
    r.expect(width(&inputs) <= 255, "too many parameter slots")?;
    Ok((inputs, result))
}
fn compatible(kind: &str, hint: &str) -> bool {
    hint == "_"
        || matches!(
            (kind, hint),
            ("A", "array" | "array<text>")
                | ("J", "boolean" | "text")
                | ("R", "array<real>")
                | ("D", "real")
        )
}
struct Body<'a, 'p> {
    name: &'p str,
    descriptor: &'p str,
    code: Reader<'a>,
    stack_limit: usize,
    slots: BTreeMap<usize, &'static str>,
    header: Vec<String>,
    inputs: String,
    result: &'static str,
}
fn string<'p>(r: &mut Reader<'_>, pool: &'p Pool, op: u8) -> Result<&'p str> {
    let index = match op {
        18 => usize::from(r.u1()?),
        19 => r.u2()?,
        _ => return Err(r.error("expected string constant")),
    };
    let Constant::Text(id) = pool.get(index) else {
        return Err(Pool::invalid(r, index));
    };
    pool.text(r, *id)
}
fn locals<'p>(
    r: &mut Reader<'_>,
    pool: &'p Pool,
    length: usize,
) -> Result<BTreeMap<usize, (&'p str, &'p str)>> {
    let mut slots = BTreeMap::new();
    let count = r.u2()?;
    if count == 0 {
        return Ok(slots);
    }
    if count != 1 || pool.name(r)? != "LocalVariableTable" {
        return Err(r.error("expected local variable table"));
    }
    let mut table = r.sized_field()?;
    let count = table.u2()?;
    table.expect(count <= 256, "too many typed locals")?;
    let mut names = BTreeSet::new();
    for _ in 0..count {
        if table.u2()? != 0 || table.u2()? != length {
            return Err(table.error("partial typed local scope"));
        }
        let name = pool.name(&mut table)?;
        let ty = pool.name(&mut table)?;
        let index = table.u2()?;
        table.expect(
            word(name) && names.insert(name) && slots.insert(index, (name, ty)).is_none(),
            "invalid or duplicate typed local",
        )?;
    }
    table.finish()?;
    Ok(slots)
}
fn method<'a, 'p>(r: &mut Reader<'a>, pool: &'p Pool) -> Result<Body<'a, 'p>> {
    let flags = r.u2()?;
    let name = pool.name(r)?;
    let descriptor = pool.name(r)?;
    let allocator = matches!(name, "newArray" | "newRealArray");
    let main = name == "main";
    r.expect(
        if allocator {
            flags == 10
                && descriptor
                    == if name == "newArray" {
                        "(JJ)[J"
                    } else {
                        "(JD)[D"
                    }
        } else {
            flags == 9 && word(name)
        },
        "invalid typed method",
    )?;
    let (inputs, result) = if main {
        r.expect(descriptor == MAIN, "invalid typed main")?;
        (String::new(), "")
    } else {
        signature(r, descriptor)?
    };
    if r.u2()? != 1 || pool.name(r)? != "Code" {
        return Err(r.error("expected one Code attribute"));
    }
    let mut attr = r.sized_field()?;
    let stack_limit = attr.u2()?;
    let max_locals = attr.u2()?;
    attr.expect(
        (1..=256).contains(&stack_limit) && max_locals <= 256,
        "invalid typed frame limits",
    )?;
    let mut code = attr.sized_field()?;
    let length = code.end - code.offset;
    attr.expect((1..=65535).contains(&length), "invalid code length")?;
    if attr.u2()? != 0 {
        return Err(attr.error("unsupported exception handlers"));
    }
    let entries = locals(&mut attr, pool, length)?;
    attr.finish()?;
    let mut slots = BTreeMap::new();
    let mut header = vec![];
    if allocator {
        code.expect(
            stack_limit == 5 && max_locals == 4 && entries.is_empty(),
            "invalid allocator layout",
        )?;
        slots.insert(0, "J");
        slots.insert(2, if name == "newArray" { "J" } else { "D" });
    } else {
        let op = code.u1()?;
        let metadata = string(&mut code, pool, op)?
            .strip_prefix(PREFIX)
            .ok_or_else(|| code.error("missing type marker"))?;
        if code.u1()? != 87 {
            return Err(code.error("expected discarded type marker"));
        }
        let mut hints = metadata.split(' ');
        code.expect(
            compatible(result, hints.next().unwrap_or_default()),
            "invalid return hint",
        )?;
        header.push(format!(".method public static {name}{descriptor}"));
        let mut next = usize::from(main);
        let mut params = inputs.bytes();
        for (index, (local, ty)) in entries {
            let kind = descriptor_kind(ty).ok_or_else(|| code.error("invalid local descriptor"))?;
            code.expect(
                index == next
                    && params.next().is_none_or(|p| kind.as_bytes()[0] == p)
                    && compatible(kind, hints.next().unwrap_or_default()),
                "invalid slot layout or type hint",
            )?;
            next += width(kind);
            slots.insert(index, kind);
            header.push(format!(".var {index} is {local} {ty}"));
        }
        code.expect(
            next == max_locals && params.next().is_none() && hints.next().is_none(),
            "incomplete typed slot layout",
        )?;
        header.push(format!("; @types {metadata}"));
    }
    Ok(Body {
        name,
        descriptor,
        code,
        stack_limit,
        slots,
        header,
        inputs,
        result,
    })
}

type Methods<'a, 'p> = BTreeMap<&'p str, Body<'a, 'p>>;

fn effect(r: &Reader<'_>, stack: &mut String, take: &str, give: &str) -> Result<()> {
    r.expect(stack.ends_with(take), "typed operand stack mismatch")?;
    stack.truncate(stack.len() - take.len());
    stack.push_str(give);
    Ok(())
}

fn invoke(
    r: &mut Reader<'_>,
    pool: &Pool,
    methods: &Methods,
    op: u8,
    stack: &mut String,
) -> Result<String> {
    let (owner, name, desc) = pool.member(r, 10)?;
    r.expect(
        word(name) && desc.starts_with('('),
        "invalid typed invocation",
    )?;
    let target = format!("{owner}/{name}{desc}");
    let virtual_call = owner == "java/io/PrintStream";
    r.expect((op == 182) == virtual_call, "wrong invocation kind")?;
    if owner == "Program" {
        let callee = methods
            .get(name)
            .filter(|callee| name != "main" && callee.descriptor == desc)
            .ok_or_else(|| r.error("unresolved typed method"))?;
        effect(r, stack, &callee.inputs, callee.result)?;
    } else {
        let entry = ABI["calls"]
            .get(&target)
            .ok_or_else(|| r.error("unsupported typed invocation"))?;
        effect(
            r,
            stack,
            entry[0].as_str().expect("ABI parameters"),
            entry[1].as_str().expect("ABI result"),
        )?;
    }
    let opcode = if virtual_call {
        "invokevirtual"
    } else {
        "invokestatic"
    };
    Ok(format!("{opcode} {target}"))
}

fn access(
    r: &Reader<'_>,
    body: &Body,
    stack: &mut String,
    slot: usize,
    kind: Kind,
    write: bool,
) -> Result<String> {
    if body.name == "main" && slot == 0 && kind == Kind::Array && !write {
        stack.push('P');
        return Ok("aload_0".to_owned());
    }
    let (prefix, ty) = match kind {
        Kind::Long => ("l", "J"),
        Kind::Double => ("d", "D"),
        Kind::Array if body.slots.get(&slot) == Some(&"R") => ("a", "R"),
        Kind::Array => ("a", "A"),
        _ => return Err(r.error("unsupported typed local instruction")),
    };
    r.expect(body.slots.get(&slot) == Some(&ty), "wrong typed local slot")?;
    let action = if write {
        effect(r, stack, ty, "")?;
        "store"
    } else {
        stack.push_str(ty);
        "load"
    };
    Ok(format!("{prefix}{action} {slot}"))
}

fn instruction(
    r: &mut Reader<'_>,
    pool: &Pool,
    methods: &Methods,
    body: &Body,
    stack: &mut String,
    op: u8,
) -> Result<String> {
    if let Some((slot, kind, write)) = local_operation(r, op)? {
        return access(r, body, stack, slot, kind, write);
    }
    match op {
        0 => Ok("nop".to_owned()),
        18 | 19 => {
            let literal = string(r, pool, op)?;
            stack.push('T');
            let quoted = serde_json::to_string(literal).expect("valid UTF-8 string");
            Ok(format!("ldc {quoted}"))
        }
        20 => {
            let id = r.u2()?;
            if let Constant::Double(n) = pool.get(id) {
                r.expect(n.is_finite(), "non-finite double constant")?;
                stack.push('D');
                return Ok(format!("ldc2_w {}", real_literal(*n)));
            }
            let Constant::Long(n) = pool.get(id) else {
                return Err(Pool::invalid(r, id));
            };
            r.expect(
                (*n as f64).abs() <= MAX_SAFE_INTEGER,
                "unsafe long constant",
            )?;
            stack.push('J');
            Ok(format!("ldc2_w {n}"))
        }
        178 => {
            let member = pool.member(r, 9)?;
            r.expect(
                member == ("java/lang/System", "out", super::PRINT_STREAM),
                "expected System.out",
            )?;
            stack.push('S');
            Ok(format!(
                "getstatic java/lang/System/out {}",
                super::PRINT_STREAM
            ))
        }
        182 | 184 => invoke(r, pool, methods, op, stack),
        188 => match r.u1()? {
            7 => {
                effect(r, stack, "I", "R")?;
                Ok("newarray double".to_owned())
            }
            11 => {
                effect(r, stack, "I", "A")?;
                Ok("newarray long".to_owned())
            }
            _ => Err(r.error("expected long or double array")),
        },
        87 => {
            r.expect(
                stack.pop().is_some_and(|ty| !matches!(ty, 'J' | 'D')),
                "invalid pop",
            )?;
            Ok("pop".to_owned())
        }
        173 | 175..=177 => {
            let (kind, mnemonic) = match op {
                173 => ("J", "lreturn"),
                175 => ("D", "dreturn"),
                176 if body.result == "R" => ("R", "areturn"),
                176 => ("A", "areturn"),
                _ => ("", "return"),
            };
            r.expect(
                kind == body.result && stack.as_str() == kind,
                "incorrect typed return",
            )?;
            stack.clear();
            Ok(mnemonic.to_owned())
        }
        _ => {
            let key = op.to_string();
            let entry = ABI["realOps"]
                .get(&key)
                .filter(|entry| stack.ends_with(entry[1].as_str().expect("ABI input")))
                .or_else(|| ABI["ops"].get(&key))
                .ok_or_else(|| r.error(format!("unsupported typed opcode {op}")))?;
            effect(
                r,
                stack,
                entry[1].as_str().expect("ABI input"),
                entry[2].as_str().expect("ABI output"),
            )?;
            Ok(entry[0].as_str().expect("ABI instruction").to_owned())
        }
    }
}

fn disassemble(
    body: &Body,
    pool: &Pool,
    methods: &Methods,
    budget: &mut usize,
) -> Result<Vec<String>> {
    let mut r = body.code;
    let mut stack = String::new();
    let mut lines = BTreeMap::new();
    let mut targets = BTreeMap::new();
    let mut terminal = false;
    while r.offset < r.end {
        r.expect(lines.len() < 16384, "too many typed instructions")?;
        let pc = r.offset;
        let incoming = match stack.as_str() {
            "" => Some(""),
            "J" => Some("J"),
            _ => None,
        };
        let op = r.u1()?;
        terminal = matches!(op, 167 | 173 | 175..=177);
        let line =
            if let Some(mnemonic) = ABI["branches"].get(op.to_string()).and_then(Value::as_str) {
                if op != 167 {
                    effect(&r, &mut stack, "I", "")?;
                }
                let delta = i16::from_be_bytes(r.bytes()?);
                let target = pc
                    .checked_add_signed(isize::from(delta))
                    .ok_or_else(|| r.error("invalid typed jump"))?;
                // A Boolean joins paths carrying one long (1 or 0).
                // All incoming stacks must agree with the fallthrough.
                let joined = if op == 167 && target == pc + 6 && stack == "J" {
                    stack.clear();
                    "J"
                } else {
                    r.expect(stack.is_empty(), "nonempty stack after jump")?;
                    ""
                };
                r.expect(
                    targets
                        .insert(target, joined)
                        .is_none_or(|other| other == joined),
                    "incompatible typed branch stacks",
                )?;
                format!("{mnemonic} L{target}")
            } else {
                instruction(&mut r, pool, methods, body, &mut stack, op)?
            };
        r.expect(
            width(&stack) <= body.stack_limit,
            "typed stack limit exceeded",
        )?;
        *budget = budget
            .checked_sub(line.len() + 1)
            .ok_or_else(|| r.error("typed source limit exceeded"))?;
        lines.insert(pc, (line, incoming));
    }
    r.expect(terminal, "typed code falls off end")?;
    // ldc2_w 1; goto done; otherwise: ldc2_w 0; done:
    // All three instructions occupy three bytes each.
    for (&target, &expected) in &targets {
        if expected == "J" {
            r.expect(
                target >= 9
                    && lines
                        .get(&(target - 9))
                        .is_some_and(|(line, _)| line == "ldc2_w 1")
                    && targets.get(&(target - 3)) == Some(&"")
                    && lines
                        .get(&(target - 3))
                        .is_some_and(|(line, _)| line == "ldc2_w 0"),
                "invalid typed Boolean join",
            )?;
        }
    }
    let mut code = Vec::new();
    for (pc, (line, incoming)) in lines {
        if let Some(expected) = targets.remove(&pc) {
            r.expect(
                incoming == Some(expected),
                if expected == "J" {
                    "missing long at typed branch target"
                } else {
                    "nonempty operand stack at typed branch target"
                },
            )?;
            code.push(format!("L{pc}:"));
        }
        if line != "nop" {
            code.push(line);
        }
    }
    r.expect(targets.is_empty(), "jump outside instruction boundaries")?;
    Ok(code)
}

pub(super) fn read(reader: &mut Reader<'_>, pool: &Pool) -> Result<LoweredProgram> {
    let count = reader.u2()?;
    reader.expect((1..=256).contains(&count), "invalid typed method count")?;
    let mut methods = Methods::new();
    let mut order = vec![];
    let mut budget = MAX_BYTES;
    for _ in 0..count {
        let body = method(reader, pool)?;
        for line in &body.header {
            budget = budget
                .checked_sub(line.len() + 1)
                .ok_or_else(|| reader.error("typed source limit exceeded"))?;
        }
        let name = body.name;
        reader.expect(
            methods.insert(name, body).is_none(),
            "duplicate typed method",
        )?;
        order.push(name);
    }
    reader.expect(methods.contains_key("main"), "missing typed main")?;
    let mut source = String::from(".class public Program\n.super java/lang/Object\n");
    for name in order {
        let body = &methods[name];
        let code = disassemble(body, pool, &methods, &mut budget)?;
        if matches!(name, "newArray" | "newRealArray") {
            reader.expect(
                ABI[if name == "newArray" {
                    "allocator"
                } else {
                    "realAllocator"
                }]
                .as_array()
                .expect("allocator definition")
                .iter()
                .map(|item| item.as_str().expect("allocator instruction"))
                .eq(code.iter().map(String::as_str)),
                "invalid typed array allocator",
            )?;
            continue;
        }
        for line in body.header.iter().chain(&code) {
            source.push_str(line);
            source.push('\n');
        }
        source.push_str(".end method\n");
        reader.expect(source.len() <= MAX_BYTES, "typed source limit exceeded")?;
    }
    read_jvm(&source)
}
