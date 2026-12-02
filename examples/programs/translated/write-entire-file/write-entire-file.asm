; Copy the entire input file to a new file without changing its bytes.

default rel
extern printf
extern ut_host_read_file
extern ut_host_text_value
extern ut_host_write_file
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "input.txt", 0
text_1: db "output.txt", 0

section .text
main:
    %push main
    %define %$contents qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
; @types _ text
    lea rdi, [text_0]
    mov rsi, 9
    call ut_bridge_text_value
    push rax
    pop rdi
    call ut_bridge_read_file
    push rax
    pop rax
    mov %$contents, rax
    lea rdi, [text_1]
    mov rsi, 10
    call ut_bridge_text_value
    push rax
    push %$contents
    pop rsi
    pop rdi
    call ut_bridge_write_file
    push rax
    add rsp, 8
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_read_file:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_read_file wrt ..plt
    leave
    ret

ut_bridge_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_value wrt ..plt
    leave
    ret

ut_bridge_write_file:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_write_file wrt ..plt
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
