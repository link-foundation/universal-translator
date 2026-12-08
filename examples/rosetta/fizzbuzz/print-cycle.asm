default rel
extern printf
global main
section .rodata
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
combined: db "FizzBuzz", 0
three: db "Fizz", 0
five: db "Buzz", 0
section .text
main:
    %push main
    %define %$item qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 1
    pop rax
    mov %$item, rax
.Lguard:
    push %$item
    push 100
    pop rcx
    pop rax
    cmp rax, rcx
    jg .Ldone
    push %$item
    push 5
    pop rcx
    pop rax
    cqo
    idiv rcx
    mov rax, rdx
    push rax
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .Lordinary
    push %$item
    push 3
    pop rcx
    pop rax
    cqo
    idiv rcx
    mov rax, rdx
    push rax
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .Lbuzz
    lea rdi, [combined]
    call print_text
    jmp .Lfinish_five
.Lbuzz:
    lea rdi, [five]
    call print_text
.Lfinish_five:
    jmp .Ladvance
.Lordinary:
    push %$item
    push 3
    pop rcx
    pop rax
    cqo
    idiv rcx
    mov rax, rdx
    push rax
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .Ldigits
    lea rdi, [three]
    call print_text
    jmp .Lfinish_ordinary
.Ldigits:
    push %$item
    pop rdi
    call print_integer
.Lfinish_ordinary:
.Ladvance:
    call print_newline
    push %$item
    push 1
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov %$item, rax
    jmp .Lguard
.Ldone:
    xor eax, eax
    leave
    ret
    %pop

print_integer:
    mov rsi, rdi
    lea rdi, [integer_format]
    jmp print
print_text:
    mov rsi, rdi
    lea rdi, [text_format]
    jmp print
print_newline:
    lea rdi, [newline_format]
print:
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
