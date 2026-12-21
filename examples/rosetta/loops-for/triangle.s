    .globl main
    .section .rodata
text_0: .asciz "*"
text_format: .asciz "%s"
line_break: .asciz "\n"

    .text
    .type main, @function
main:
    .set main.length, -8
    .set main.position, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $1
    popq %rax
    movq %rax, main.length(%rbp)
.Lmain_row:
    pushq main.length(%rbp)
    pushq $5
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_done
    pushq $1
    popq %rax
    movq %rax, main.position(%rbp)
.Lmain_column:
    pushq main.position(%rbp)
    pushq main.length(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_end_row
    leaq text_0(%rip), %rdi
    call print_text
    pushq main.position(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.position(%rbp)
    jmp .Lmain_column
.Lmain_end_row:
    call print_newline
    pushq main.length(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.length(%rbp)
    jmp .Lmain_row
.Lmain_done:
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_text:
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
