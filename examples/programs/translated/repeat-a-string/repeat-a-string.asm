default rel
extern printf
extern ut_host_join_text
extern ut_host_print_text_value
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "", 0
text_1: db "ha", 0
text_2: db "*", 0

section .text
; Repeat a text a given number of times
repeat:
    %push repeat
    %define %$text qword [rbp - 8]
    %define %$count qword [rbp - 16]
    %define %$result qword [rbp - 24]
    %define %$index qword [rbp - 32]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$text, rdi
    mov %$count, rsi
; @types text text _ text _
    lea rdi, [text_0]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rax
    mov %$result, rax
    push 0
    pop rax
    mov %$index, rax
.L1:
    push %$index
    push %$count
    pop rcx
    pop rax
    cmp rax, rcx
    jge .L2
    push %$result
    push %$text
    pop rsi
    pop rdi
    call ut_bridge_join_text
    push rax
    pop rax
    mov %$result, rax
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
    push %$result
    pop rax
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_1]
    mov rsi, 2
    call ut_bridge_text_value
    push rax
    push 5
    pop rsi
    pop rdi
    call repeat
    push rax
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    lea rdi, [text_2]
    mov rsi, 1
    call ut_bridge_text_value
    push rax
    push 3
    pop rsi
    pop rdi
    call repeat
    push rax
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
