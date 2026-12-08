default rel
extern printf
extern ut_host_random_below
global main

section .rodata
number_format: db "%lld", 0
line_break: db 10, 0

section .text
main:
    %push main
    %define %$chosen qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
.draw:
    push 1
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    je .finished
    push 20
    pop rdi
    call ut_bridge_random_below
    push rax
    pop rax
    mov %$chosen, rax
    push %$chosen
    pop rdi
    call print_integer
    call print_newline
    push %$chosen
    push 10
    pop rcx
    pop rax
    cmp rax, rcx
    jne .again
    jmp .finished
.again:
    push 20
    pop rdi
    call ut_bridge_random_below
    push rax
    pop rdi
    call print_integer
    call print_newline
    jmp .draw
.finished:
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
ut_bridge_random_below:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_random_below wrt ..plt
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
