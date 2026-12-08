    .globl main
    .section .rodata
number_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
.type main, @function
main:
    .set main.chosen, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
.Lmain_draw:
    pushq $1
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    je .Lmain_finished
    pushq $20
    popq %rdi
    call ut_bridge_random_below
    pushq %rax
    popq %rax
    movq %rax, main.chosen(%rbp)
    pushq main.chosen(%rbp)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.chosen(%rbp)
    pushq $10
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lmain_again
    jmp .Lmain_finished
.Lmain_again:
    pushq $20
    popq %rdi
    call ut_bridge_random_below
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    jmp .Lmain_draw
.Lmain_finished:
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
ut_bridge_random_below:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_random_below@PLT
    leave
    ret

    .section .note.GNU-stack,"",@progbits
