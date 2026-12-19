default rel
extern printf
global main

section .rodata
text_0: db "*", 0
text_format: db "%s", 0
line_break: db 10, 0

section .text
main:
    %push main
    %define %$length qword [rbp - 8]
    %define %$position qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 1
    pop rax
    mov %$length, rax
.row:
    push %$length
    push 5
    pop rcx
    pop rax
    cmp rax, rcx
    jg .done
    push 1
    pop rax
    mov %$position, rax
.column:
    push %$position
    push %$length
    pop rcx
    pop rax
    cmp rax, rcx
    jg .end_row
    lea rdi, [text_0]
    call print_text
    push %$position
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$position, rax
    jmp .column
.end_row:
    call print_newline
    push %$length
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$length, rax
    jmp .row
.done:
    xor eax, eax
    leave
    ret
    %pop

print_text:
    mov rsi, rdi
    lea rdi, [text_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
