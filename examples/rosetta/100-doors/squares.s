    .globl main
    .section .rodata
course_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
    .type main, @function
main:
    .set main.root, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $1
    popq %rax
    movq %rax, main.root(%rbp)
.Lmain_squares:
    pushq main.root(%rbp)
    pushq $10
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_done
    pushq main.root(%rbp)
    pushq main.root(%rbp)
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.root(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.root(%rbp)
    jmp .Lmain_squares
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
