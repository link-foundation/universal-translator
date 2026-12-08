    .globl main
    .section .rodata
course_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
    .type main, @function
main:
    .set main.course, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $-4
    popq %rax
    movq %rax, main.course(%rbp)
.Lmain_cross_zero:
    pushq main.course(%rbp)
    pushq $7
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_multiples_start
    pushq main.course(%rbp)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.course(%rbp)
    pushq $3
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.course(%rbp)
    jmp .Lmain_cross_zero
.Lmain_multiples_start:
    pushq $0
    popq %rax
    movq %rax, main.course(%rbp)
.Lmain_multiples:
    pushq main.course(%rbp)
    pushq $10
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_done
    pushq main.course(%rbp)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.course(%rbp)
    pushq $5
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.course(%rbp)
    jmp .Lmain_multiples
.Lmain_done:
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq course_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
