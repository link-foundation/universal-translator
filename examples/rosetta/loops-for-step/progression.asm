default rel
extern printf
global main

section .rodata
course_format: db "%lld", 0
line_break: db 10, 0

section .text
main:
    %push main
    %define %$course qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push -4
    pop rax
    mov %$course, rax
.cross_zero:
    push %$course
    push 7
    pop rcx
    pop rax
    cmp rax, rcx
    jg .multiples_start
    push %$course
    pop rdi
    call print_integer
    call print_newline
    push %$course
    push 3
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$course, rax
    jmp .cross_zero
.multiples_start:
    push 0
    pop rax
    mov %$course, rax
.multiples:
    push %$course
    push 10
    pop rcx
    pop rax
    cmp rax, rcx
    jg .done
    push %$course
    pop rdi
    call print_integer
    call print_newline
    push %$course
    push 5
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$course, rax
    jmp .multiples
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
