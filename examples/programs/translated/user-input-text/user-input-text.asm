; Read and print one line supplied on standard input.

default rel
extern printf
extern ut_host_print_text_value
extern ut_host_read_line
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
main:
    %push main
    %define %$line qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
; @types _ text
    call ut_bridge_read_line
    push rax
    pop rax
    mov %$line, rax
    push %$line
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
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

ut_bridge_read_line:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_read_line wrt ..plt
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
