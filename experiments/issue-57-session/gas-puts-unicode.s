    .section .rodata
greeting: .asciz "café\000ignored"

    .text
    .globl main
    .type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq greeting(%rip), %rdi
    call puts@PLT
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

    .section .note.GNU-stack,"",@progbits
