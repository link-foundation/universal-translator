; Reverse the scalar values in a text

default rel
extern printf
extern ut_host_join_text
extern ut_host_print_text_value
extern ut_host_text_scalar_characters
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
    %define %$reversed qword [rbp - 16]
    %define %$characters qword [rbp - 24]
    %define %$index qword [rbp - 32]
    %define %$scalar qword [rbp - 40]
    push rbp
    mov rbp, rsp
    sub rsp, 48
; @types _ text text array<text> _ text
    lea rdi, [text_0]
    mov rsi, 8
    call ut_bridge_text_value
    push rax
    pop rax
    mov %$input, rax
    lea rdi, [text_1]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rax
    mov %$reversed, rax
    push %$input
    pop rdi
    call ut_bridge_text_scalar_characters
    push rax
    pop rax
    mov %$characters, rax
    push 0
    pop rax
    mov %$index, rax
.L1:
    push %$index
    push %$characters
    pop rax
    push qword [rax - 8]
    pop rcx
    pop rax
    cmp rax, rcx
    jge .L2
    push %$characters
    push %$index
    pop rcx
    pop rax
    push qword [rax + rcx * 8]
    pop rax
    mov %$scalar, rax
    push %$scalar
    push %$reversed
    pop rsi
    pop rdi
    call ut_bridge_join_text
    push rax
    pop rax
    mov %$reversed, rax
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
    push %$reversed
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_join_text:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_join_text wrt ..plt
    leave
    ret

ut_bridge_print_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_print_text_value wrt ..plt
    leave
    ret

ut_bridge_text_scalar_characters:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_scalar_characters wrt ..plt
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
