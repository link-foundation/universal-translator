    .globl main
    .section .rodata
product_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
    .type product_to, @function
product_to:
    .set product_to.bound, -8
    .set product_to.factor, -16
    .set product_to.product, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, product_to.bound(%rbp)
    pushq $2
    popq %rax
    movq %rax, product_to.factor(%rbp)
    pushq $1
    popq %rax
    movq %rax, product_to.product(%rbp)
.Lproduct_to_guard:
    pushq product_to.factor(%rbp)
    pushq product_to.bound(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lproduct_to_done
    pushq product_to.product(%rbp)
    pushq product_to.factor(%rbp)
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, product_to.product(%rbp)
    pushq product_to.factor(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, product_to.factor(%rbp)
    jmp .Lproduct_to_guard
.Lproduct_to_done:
    pushq product_to.product(%rbp)
    popq %rax
    leave
    ret
    .size product_to, .-product_to

    .type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    pushq $0
    popq %rdi
    call product_to
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $1
    popq %rdi
    call product_to
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $5
    popq %rdi
    call product_to
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq $10
    popq %rdi
    call product_to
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
    leaq product_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
