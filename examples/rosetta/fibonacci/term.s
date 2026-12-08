    .globl main
    .section .rodata
term_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
    .type term, @function
term:
    .set term.remaining, -8
    .set term.older, -16
    .set term.newer, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, term.remaining(%rbp)
    pushq $0
    popq %rax
    movq %rax, term.older(%rbp)
    pushq $1
    popq %rax
    movq %rax, term.newer(%rbp)
.Lterm_guard:
    pushq term.remaining(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jle .Lterm_done
    pushq term.older(%rbp)
    pushq term.newer(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, term.older(%rbp)
    pushq term.newer(%rbp)
    pushq term.older(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, term.newer(%rbp)
    pushq term.remaining(%rbp)
    pushq $2
    popq %rcx
    popq %rax
    subq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, term.remaining(%rbp)
    jmp .Lterm_guard
.Lterm_done:
    pushq term.older(%rbp)
    pushq term.remaining(%rbp)
    pushq term.newer(%rbp)
    pushq term.older(%rbp)
    popq %rcx
    popq %rax
    subq %rcx, %rax
    pushq %rax
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
    .size term, .-term

    .type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    pushq $0
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $1
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $2
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $7
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $12
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $20
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $40
    popq %rdi
    call term
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq term_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
