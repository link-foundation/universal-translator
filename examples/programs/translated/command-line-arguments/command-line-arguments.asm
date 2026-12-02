; Print each command-line argument in order.

default rel
extern printf
extern ut_host_print_text_value
extern ut_host_process_arguments
extern ut_host_start
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
main:
    %push main
    %define %$arguments_list qword [rbp - 8]
    %define %$index qword [rbp - 16]
    %define %$argument qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    call ut_bridge_start
; @types _ array<text> _ text
    push 0
    pop rdi
    call ut_bridge_process_arguments
    push rax
    pop rax
    mov %$arguments_list, rax
    push 0
    pop rax
    mov %$index, rax
.L1:
    push %$index
    push %$arguments_list
    pop rax
    push qword [rax - 8]
    pop rcx
    pop rax
    cmp rax, rcx
    jge .L2
    push %$arguments_list
    push %$index
    pop rcx
    pop rax
    push qword [rax + rcx * 8]
    pop rax
    mov %$argument, rax
    push %$argument
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    push %$index
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$index, rax
    jmp .L1
.L2:
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_print_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_print_text_value wrt ..plt
    leave
    ret

ut_bridge_process_arguments:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_process_arguments wrt ..plt
    leave
    ret

ut_bridge_start:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_start wrt ..plt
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
