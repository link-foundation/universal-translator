//! Stack arguments for native calls, mirroring machine-stack-arguments.js.
//! The operands are pushed left to right. The ABI expects the first spilled
//! argument at the lowest address, below the live expression stack.
use super::lowering::Instruction;
use super::machine_native_io::NativeAbi;

pub(super) const REGISTERS: [&str; 6] = ["rdi", "rsi", "rdx", "rcx", "r8", "r9"];

impl NativeAbi {
    pub(super) fn stack_call(self, name: &str, count: usize) -> Vec<String> {
        if matches!(self, Self::Arm64) {
            return arm_call(name, count);
        }
        // Save the address above the operands across the call. Put any
        // alignment padding above the arguments, next to the saved pointer.
        let gas = matches!(self, Self::Gas);
        let extra = count - REGISTERS.len();
        let pad = extra.is_multiple_of(2);
        let saved = 8 * (extra + usize::from(pad));
        let mut lines = if gas {
            vec![
                format!("leaq {}(%rsp), %r11", count * 8),
                "andq $-16, %rsp".into(),
                "pushq %r11".into(),
            ]
        } else {
            vec![
                format!("lea r11, [rsp + {}]", count * 8),
                "and rsp, -16".into(),
                "push r11".into(),
            ]
        };
        if pad {
            lines.push(if gas { "subq $8, %rsp" } else { "sub rsp, 8" }.into());
        }
        for (i, reg) in REGISTERS.iter().enumerate() {
            let offset = 8 * (i + 1);
            lines.push(if gas {
                format!("movq -{offset}(%r11), %{reg}")
            } else {
                format!("mov {reg}, [r11 - {offset}]")
            });
        }
        for i in (REGISTERS.len() + 1..=count).rev() {
            lines.push(if gas {
                format!("pushq -{}(%r11)", 8 * i)
            } else {
                format!("push qword [r11 - {}]", 8 * i)
            });
        }
        lines.push(format!("call {name}"));
        lines.push(if gas {
            format!("movq {saved}(%rsp), %rsp")
        } else {
            format!("mov rsp, [rsp + {saved}]")
        });
        lines
    }

    pub(super) fn stack_parameter(self, index: usize, slot: &str, frame: usize) -> [String; 2] {
        let offset = 16 + 8 * (index - REGISTERS.len());
        match self {
            Self::Nasm => [
                format!("mov rax, [rbp + {offset}]"),
                format!("mov %${slot}, rax"),
            ],
            Self::Gas => [
                format!("movq {offset}(%rbp), %rax"),
                format!("movq %rax, {slot}(%rbp)"),
            ],
            Self::Arm64 => [
                format!("ldr x9, [x29, #{}]", frame + 16 + 8 * (index - 8)),
                format!("str x9, [x29, #{slot}]"),
            ],
        }
    }

    pub(super) fn read_stack_parameters(
        self,
        lines: &[String],
        index: &mut usize,
        count: &mut usize,
        slots: &[String],
    ) {
        let first = if matches!(self, Self::Arm64) {
            8
        } else {
            REGISTERS.len()
        };
        if *count != first {
            return;
        }
        let frame = slots.len().div_ceil(2) * 16;
        for slot in slots.iter().skip(first) {
            let expected = self.stack_parameter(*count, slot, frame);
            if !lines[*index..].starts_with(&expected) {
                break;
            }
            *count += 1;
            *index += 2;
        }
    }
}

fn arm_call(name: &str, count: usize) -> Vec<String> {
    // SP stays aligned. Pack the outgoing eight-byte words separately from
    // the sixteen-byte stack cells used by the expression evaluator.
    let size = (count - 8).div_ceil(2) * 16;
    let mut lines: Vec<_> = (0..8)
        .map(|i| format!("ldr x{i}, [sp, #{}]", 16 * (count - i - 1)))
        .collect();
    lines.push("mov x10, sp".into());
    lines.push(format!("sub sp, sp, #{size}"));
    for i in 8..count {
        lines.push(format!("ldr x9, [x10, #{}]", 16 * (count - i - 1)));
        lines.push(format!("str x9, [sp, #{}]", 8 * (i - 8)));
    }
    lines.push(format!("bl {name}"));
    lines.push(format!("add sp, sp, #{size}"));
    lines.push(format!("add sp, sp, #{}", 16 * count));
    lines
}

// The first displacement identifies the candidate call. Check all of its
// instructions against the writer, including stack restoration.
pub(super) fn read_stack_call(lines: &[String], target: &str) -> Option<(Instruction, usize)> {
    let (abi, prefix, suffix) = match target {
        "nasm" => (NativeAbi::Nasm, "lea r11, [rsp + ", "]"),
        "gas" => (NativeAbi::Gas, "leaq ", "(%rsp), %r11"),
        "arm64" => (NativeAbi::Arm64, "ldr x0, [sp, #", "]"),
        _ => return None,
    };
    let offset = lines
        .first()?
        .strip_prefix(prefix)?
        .strip_suffix(suffix)?
        .parse::<usize>()
        .ok()?;
    let (count, branch, op) = if matches!(abi, NativeAbi::Arm64) {
        let count = offset / 16 + 1;
        if !(9..=255).contains(&count) {
            return None;
        }
        (count, 10 + 2 * (count - 8), "bl ")
    } else {
        let count = offset / 8;
        if count <= REGISTERS.len() {
            return None;
        }
        (
            count,
            3 + count + usize::from(count.is_multiple_of(2)),
            "call ",
        )
    };
    let name = lines.get(branch)?.strip_prefix(op)?;
    if name.is_empty() || !name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_') {
        return None;
    }
    let call = abi.stack_call(name, count);
    lines
        .starts_with(&call)
        .then(|| (Instruction::Call(name.into(), count), call.len()))
}
