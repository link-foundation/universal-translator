default rel
extern printf
global main

section .rodata
course_format: db "%lld", 0
line_break: db 10, 0

section .text
main:
    %push main
    %define %$root qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 1
    pop rax
    mov %$root, rax
.squares:
    push %$root
    push 10
    pop rcx
    pop rax
    cmp rax, rcx
    jg .done
    push %$root
    push %$root
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$root
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$root, rax
    jmp .squares
.done:
    xor eax, eax
    leave
    ret
    %pop

print_integer:
    mov rsi, rdi
    lea rdi, [course_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
