default rel
extern printf
global main

section .rodata
term_format: db "%lld", 0
line_break: db 10, 0

section .text
term:
    %push term
    %define %$remaining qword [rbp - 8]
    %define %$older qword [rbp - 16]
    %define %$newer qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$remaining, rdi
    push 0
    pop rax
    mov %$older, rax
    push 1
    pop rax
    mov %$newer, rax
.guard:
    push %$remaining
    push 1
    pop rcx
    pop rax
    cmp rax, rcx
    jle .done
    push %$older
    push %$newer
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$older, rax
    push %$newer
    push %$older
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$newer, rax
    push %$remaining
    push 2
    pop rcx
    pop rax
    sub rax, rcx
    push rax
    pop rax
    mov %$remaining, rax
    jmp .guard
.done:
    push %$older
    push %$remaining
    push %$newer
    push %$older
    pop rcx
    pop rax
    sub rax, rcx
    push rax
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    push 0
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 1
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 2
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 7
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 12
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 20
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 40
    pop rdi
    call term
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

print_integer:
    mov rsi, rdi
    lea rdi, [term_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
