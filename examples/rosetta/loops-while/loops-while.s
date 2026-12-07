    .globl main
    .section .rodata
number_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
.type main, @function
main:
    .set main.remaining, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $1024
    popq %rax
    movq %rax, main.remaining(%rbp)
.Lmain_test:
    pushq main.remaining(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jl .Lmain_done
    pushq main.remaining(%rbp)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.remaining(%rbp)
    pushq $2
    popq %rcx
    popq %rax
    cqto
    idivq %rcx
    pushq %rax
    popq %rax
    movq %rax, main.remaining(%rbp)
    jmp .Lmain_test
.Lmain_done:
    xorl %eax, %eax
    leave
    ret
.size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq number_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
