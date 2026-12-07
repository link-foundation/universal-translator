; Count the scalar values in a text

default rel
extern printf
extern ut_host_text_scalar_length
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "a", 240, 159, 152, 128, "e", 204, 129, 0
text_1: db "", 0

section .text
main:
    %push main
    %define %$input qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
; @types _ text
    lea rdi, [text_0]
    mov rsi, 8
    call ut_bridge_text_value
    push rax
    pop rax
    mov %$input, rax
    push %$input
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_1]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_text_scalar_length:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_scalar_length wrt ..plt
    leave
    ret

ut_bridge_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_value wrt ..plt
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
