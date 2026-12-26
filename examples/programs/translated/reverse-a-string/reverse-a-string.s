# Reverse the scalar values in a text

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "a\360\237\230\200e\314\201"
text_1: .asciz ""

    .text
.type main, @function
main:
    .set main.input, -8
    .set main.reversed, -16
    .set main.characters, -24
    .set main.index, -32
    .set main.scalar, -40
    pushq %rbp
    movq %rsp, %rbp
    subq $48, %rsp
# @types _ text text array<text> _ text
    leaq text_0(%rip), %rdi
    movq $8, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    movq %rax, main.input(%rbp)
    leaq text_1(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    movq %rax, main.reversed(%rbp)
    pushq main.input(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_characters
    pushq %rax
    popq %rax
    movq %rax, main.characters(%rbp)
    pushq $0
    popq %rax
    movq %rax, main.index(%rbp)
.Lmain_L1:
    pushq main.index(%rbp)
    pushq main.characters(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lmain_L2
    pushq main.characters(%rbp)
    pushq main.index(%rbp)
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, main.scalar(%rbp)
    pushq main.scalar(%rbp)
    pushq main.reversed(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_join_text
    pushq %rax
    popq %rax
    movq %rax, main.reversed(%rbp)
    pushq main.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.index(%rbp)
    jmp .Lmain_L1
.Lmain_L2:
    pushq main.reversed(%rbp)
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_join_text:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_join_text@PLT
    leave
    ret

ut_bridge_print_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_print_text_value@PLT
    leave
    ret

ut_bridge_text_scalar_characters:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_characters@PLT
    leave
    ret

ut_bridge_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_value@PLT
    leave
    ret

print_integer:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq integer_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_text:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_newline:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    leaq newline_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

    .section .note.GNU-stack,"",@progbits
