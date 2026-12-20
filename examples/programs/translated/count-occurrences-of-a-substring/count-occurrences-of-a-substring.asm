; Count non-overlapping occurrences of a substring

default rel
extern printf
extern ut_host_text_scalar_length
extern ut_host_text_scalar_slice
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db 240, 159, 152, 128, "a", 240, 159, 152, 128, "a", 240, 159, 152, 128, 0
text_1: db 240, 159, 152, 128, "a", 0
text_2: db "aaaaa", 0
text_3: db "aa", 0
text_4: db 240, 159, 152, 128, 0
text_5: db "", 0

section .text
occurrences:
    %push occurrences
    %define %$haystack qword [rbp - 8]
    %define %$needle qword [rbp - 16]
    %define %$width qword [rbp - 24]
    %define %$count qword [rbp - 32]
    %define %$index qword [rbp - 40]
    %define %$size qword [rbp - 48]
    push rbp
    mov rbp, rsp
    sub rsp, 48
    mov %$haystack, rdi
    mov %$needle, rsi
; @types _ text text _ _ _ _
    push %$needle
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rax
    mov %$width, rax
    push %$width
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L1
    push 0
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push 0
    pop rax
    mov %$count, rax
    push 0
    pop rax
    mov %$index, rax
    push %$haystack
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rax
    mov %$size, rax
.L3:
    push %$index
    push %$width
    pop rcx
    pop rax
    add rax, rcx
    push rax
    push %$size
    pop rcx
    pop rax
    cmp rax, rcx
    jg .L4
    push %$haystack
    push %$index
    push %$index
    push %$width
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_slice
    push rax
    push %$needle
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L5
    push %$count
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$count, rax
    push %$index
    push %$width
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$index, rax
    jmp .L6
.L5:
    push %$index
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$index, rax
.L6:
    jmp .L3
.L4:
    push %$count
    pop rax
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_0]
    mov rsi, 14
    call ut_bridge_text_value
    push rax
    lea rdi, [text_1]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call occurrences
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_2]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    lea rdi, [text_3]
    mov rsi, 2
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call occurrences
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_4]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    lea rdi, [text_5]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call occurrences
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

ut_bridge_text_scalar_slice:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_scalar_slice wrt ..plt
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
