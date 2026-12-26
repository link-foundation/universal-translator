default rel
extern printf
extern ut_host_stack_create
extern ut_host_stack_peek
extern ut_host_stack_pop
extern ut_host_stack_push
extern ut_host_stack_size
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
main:
    %push main
    %define %$stack qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_bridge_stack_create
    push rax
    pop rax
    mov %$stack, rax
    push %$stack
    push 1
    pop rsi
    pop rdi
    call ut_bridge_stack_push
    push rax
    add rsp, 8
    push %$stack
    push 2
    pop rsi
    pop rdi
    call ut_bridge_stack_push
    push rax
    add rsp, 8
    push %$stack
    pop rdi
    call ut_bridge_stack_peek
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$stack
    pop rdi
    call ut_bridge_stack_pop
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$stack
    pop rdi
    call ut_bridge_stack_pop
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$stack
    pop rdi
    call ut_bridge_stack_size
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_stack_create:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_stack_create wrt ..plt
    leave
    ret

ut_bridge_stack_peek:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_stack_peek wrt ..plt
    leave
    ret

ut_bridge_stack_pop:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_stack_pop wrt ..plt
    leave
    ret

ut_bridge_stack_push:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_stack_push wrt ..plt
    leave
    ret

ut_bridge_stack_size:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_stack_size wrt ..plt
    leave
    ret

print_integer:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [integer_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_text:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [text_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_newline:
    push rbp
    mov rbp, rsp
    and rsp, -16
    lea rdi, [newline_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
