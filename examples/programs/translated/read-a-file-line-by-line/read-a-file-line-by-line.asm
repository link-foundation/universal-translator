; Print each line of a UTF-8 file.

default rel
extern printf
extern ut_host_print_text_value
extern ut_host_read_file_lines
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "input.txt", 0

section .text
main:
    %push main
    %define %$lines qword [rbp - 8]
    %define %$index qword [rbp - 16]
    %define %$line qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
; @types _ array<text> _ text
    lea rdi, [text_0]
    mov rsi, 9
    call ut_bridge_text_value
    push rax
    pop rdi
    call ut_bridge_read_file_lines
    push rax
    pop rax
    mov %$lines, rax
    push 0
    pop rax
    mov %$index, rax
.L1:
    push %$index
    push %$lines
    pop rax
    push qword [rax - 8]
    pop rcx
    pop rax
    cmp rax, rcx
    jge .L2
    push %$lines
    push %$index
    pop rcx
    pop rax
    push qword [rax + rcx * 8]
    pop rax
    mov %$line, rax
    push %$line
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

ut_bridge_read_file_lines:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_read_file_lines wrt ..plt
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
