; Check if a text reads the same in both directions

default rel
extern printf
extern ut_host_print_text_value
extern ut_host_text_scalar_at
extern ut_host_text_scalar_length
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "no", 0
text_1: db "yes", 0
text_2: db 240, 159, 152, 128, "a", 240, 159, 152, 128, 0
text_3: db 240, 159, 152, 128, "ab", 0
text_4: db "", 0

section .text
palindrome:
    %push palindrome
    %define %$input qword [rbp - 8]
    %define %$size qword [rbp - 16]
    %define %$index qword [rbp - 24]
    %define %$first qword [rbp - 32]
    %define %$last qword [rbp - 40]
    push rbp
    mov rbp, rsp
    sub rsp, 48
    mov %$input, rdi
; @types text text _ _ text text
    push %$input
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rax
    mov %$size, rax
    push 0
    pop rax
    mov %$index, rax
.L1:
    push %$index
    push %$size
    pop rcx
    pop rax
    cmp rax, rcx
    jge .L2
    push %$input
    push %$index
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_at
    push rax
    pop rax
    mov %$first, rax
    push %$input
    push %$size
    push %$index
    pop rcx
    pop rax
    sub rax, rcx
    push rax
    push 1
    pop rcx
    pop rax
    sub rax, rcx
    push rax
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_at
    push rax
    pop rax
    mov %$last, rax
    push %$first
    push %$last
    pop rcx
    pop rax
    cmp rax, rcx
    je .L3
    lea rdi, [text_0]
    mov rsi, 2
    call ut_bridge_text_value
    push rax
    pop rax
    leave
    ret
    jmp .L4
.L3:
.L4:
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
    lea rdi, [text_1]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_2]
    mov rsi, 9
    call ut_bridge_text_value
    push rax
    pop rdi
    call palindrome
    push rax
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    lea rdi, [text_3]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    pop rdi
    call palindrome
    push rax
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    lea rdi, [text_4]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rdi
    call palindrome
    push rax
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

ut_bridge_text_scalar_at:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_scalar_at wrt ..plt
    leave
    ret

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
