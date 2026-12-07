default rel
extern printf
global main

section .rodata
number_format: db "%lld", 0
line_break: db 10, 0

section .text
main:
    %push main
    %define %$remaining qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 1024
    pop rax
    mov %$remaining, rax
.test:
    push %$remaining
    push 1
    pop rcx
    pop rax
    cmp rax, rcx
    jl .done
    push %$remaining
    pop rdi
    call print_integer
    call print_newline
    push %$remaining
    push 2
    pop rcx
    pop rax
    cqo
    idiv rcx
    push rax
    pop rax
    mov %$remaining, rax
    jmp .test
.done:
    xor eax, eax
    leave
    ret
    %pop

print_integer:
    mov rsi, rdi
    lea rdi, [number_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
