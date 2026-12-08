default rel
extern printf
global main

section .rodata
product_format: db "%lld", 0
line_break: db 10, 0

section .text
product_to:
    %push product_to
    %define %$bound qword [rbp - 8]
    %define %$factor qword [rbp - 16]
    %define %$product qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$bound, rdi
    push 2
    pop rax
    mov %$factor, rax
    push 1
    pop rax
    mov %$product, rax
.guard:
    push %$factor
    push %$bound
    pop rcx
    pop rax
    cmp rax, rcx
    jg .done
    push %$product
    push %$factor
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rax
    mov %$product, rax
    push %$factor
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$factor, rax
    jmp .guard
.done:
    push %$product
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
    call product_to
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 1
    pop rdi
    call product_to
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 5
    pop rdi
    call product_to
    push rax
    pop rdi
    call print_integer
    call print_newline
    push 10
    pop rdi
    call product_to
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
    lea rdi, [product_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
