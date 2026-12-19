"""Write native assembly fixtures for a multiple-of-five-first FizzBuzz loop."""

from pathlib import Path

DIRECTORY = Path(__file__).resolve().parents[3] / "examples/rosetta/fizzbuzz"

ASSEMBLY = {
    "asm": {
        "header": """
default rel
extern printf
global main
section .rodata
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
combined: db "FizzBuzz", 0
three: db "Fizz", 0
five: db "Buzz", 0
section .text
main:
    %push main
    %define %$item qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
""",
        "label": ".L",
        "push_local": "push %$item",
        "push_number": "push {number}",
        "save": "pop rax\n    mov %$item, rax",
        "print_integer": "pop rdi\n    call print_integer",
        "print_text": "lea rdi, [{value}]\n    call print_text",
        "newline": "call print_newline",
        "arithmetic": {
            "add": "pop rcx\n    pop rax\n    add rax, rcx\n    push rax",
            "rem": "pop rcx\n    pop rax\n    cqo\n    idiv rcx\n    mov rax, rdx\n    push rax",
        },
        "compare": "pop rcx\n    pop rax\n    cmp rax, rcx",
        "greater": "jg",
        "different": "jne",
        "jump": "jmp",
        "footer": """
    xor eax, eax
    leave
    ret
    %pop

print_integer:
    mov rsi, rdi
    lea rdi, [integer_format]
    jmp print
print_text:
    mov rsi, rdi
    lea rdi, [text_format]
    jmp print
print_newline:
    lea rdi, [newline_format]
print:
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
""",
    },
    "s": {
        "header": """
    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\\n"
combined: .asciz "FizzBuzz"
three: .asciz "Fizz"
five: .asciz "Buzz"
    .text
    .type main, @function
main:
    .set main.item, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
""",
        "label": ".Lmain_",
        "push_local": "pushq main.item(%rbp)",
        "push_number": "pushq ${number}",
        "save": "popq %rax\n    movq %rax, main.item(%rbp)",
        "print_integer": "popq %rdi\n    call print_integer",
        "print_text": "leaq {value}(%rip), %rdi\n    call print_text",
        "newline": "call print_newline",
        "arithmetic": {
            "add": "popq %rcx\n    popq %rax\n    addq %rcx, %rax\n    pushq %rax",
            "rem": "popq %rcx\n    popq %rax\n    cqto\n    idivq %rcx\n    movq %rdx, %rax\n    pushq %rax",
        },
        "compare": "popq %rcx\n    popq %rax\n    cmpq %rcx, %rax",
        "greater": "jg",
        "different": "jne",
        "jump": "jmp",
        "footer": """
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq integer_format(%rip), %rdi
    jmp print
print_text:
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    jmp print
print_newline:
    leaq newline_format(%rip), %rdi
print:
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
""",
    },
    "arm64": {
        "header": """
    .global main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\\n"
combined: .asciz "FizzBuzz"
three: .asciz "Fizz"
five: .asciz "Buzz"
    .text
    .type main, %function
main:
    .set main.item, 0
    stp x29, x30, [sp, #-16]!
    sub sp, sp, #16
    mov x29, sp
""",
        "label": ".Lmain_",
        "push_local": "ldr x0, [x29, #main.item]\n    str x0, [sp, #-16]!",
        "push_number": "mov x0, #{number}\n    str x0, [sp, #-16]!",
        "save": "ldr x0, [sp], #16\n    str x0, [x29, #main.item]",
        "print_integer": "ldr x0, [sp], #16\n    bl print_integer",
        "print_text": "adrp x0, {value}\n    add x0, x0, :lo12:{value}\n    bl print_text",
        "newline": "bl print_newline",
        "arithmetic": {
            "add": "ldr x1, [sp], #16\n    ldr x0, [sp], #16\n    add x0, x0, x1\n    str x0, [sp, #-16]!",
            "rem": "ldr x1, [sp], #16\n    ldr x0, [sp], #16\n    sdiv x2, x0, x1\n    msub x0, x2, x1, x0\n    str x0, [sp, #-16]!",
        },
        "compare": "ldr x1, [sp], #16\n    ldr x0, [sp], #16\n    cmp x0, x1",
        "greater": "b.gt",
        "different": "b.ne",
        "jump": "b",
        "footer": """
    mov x0, #0
    mov sp, x29
    add sp, sp, #16
    ldp x29, x30, [sp], #16
    ret
    .size main, .-main

print_integer:
    mov x1, x0
    adrp x0, integer_format
    add x0, x0, :lo12:integer_format
    b printf
print_text:
    mov x1, x0
    adrp x0, text_format
    add x0, x0, :lo12:text_format
    b printf
print_newline:
    adrp x0, newline_format
    add x0, x0, :lo12:newline_format
    b printf
""",
    },
}


def program(machine):
    prefix = machine["label"]
    lines = [machine["header"].lstrip().rstrip()]

    def emit(instruction):
        lines.append("    " + instruction)

    def label(name):
        lines.append(prefix + name + ":")

    def number(value):
        emit(machine["push_number"].format(number=value))

    def branch(kind, dest):
        emit(f"{machine[kind]} {prefix}{dest}")

    def check_remainder(divisor, dest):
        emit(machine["push_local"])
        number(divisor)
        emit(machine["arithmetic"]["rem"])
        number(0)
        emit(machine["compare"])
        branch("different", dest)

    number(1)
    emit(machine["save"])
    label("guard")
    emit(machine["push_local"])
    number(100)
    emit(machine["compare"])
    branch("greater", "done")
    check_remainder(5, "ordinary")
    check_remainder(3, "buzz")
    emit(machine["print_text"].format(value="combined"))
    branch("jump", "finish_five")
    label("buzz")
    emit(machine["print_text"].format(value="five"))
    label("finish_five")
    branch("jump", "advance")
    label("ordinary")
    check_remainder(3, "digits")
    emit(machine["print_text"].format(value="three"))
    branch("jump", "finish_ordinary")
    label("digits")
    emit(machine["push_local"])
    emit(machine["print_integer"])
    label("finish_ordinary")
    label("advance")
    emit(machine["newline"])
    emit(machine["push_local"])
    number(1)
    emit(machine["arithmetic"]["add"])
    emit(machine["save"])
    branch("jump", "guard")
    label("done")
    return "\n".join(lines) + machine["footer"]


if __name__ == "__main__":
    for extension, machine in ASSEMBLY.items():
        (DIRECTORY / f"print-cycle.{extension}").write_text(program(machine), encoding="utf8")
