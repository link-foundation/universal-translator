# Count the scalar values in a text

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
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
# @types _ text
    leaq text_0(%rip), %rdi
    movq $8, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    movq %rax, main.input(%rbp)
    pushq main.input(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_1(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_text_scalar_length:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_length@PLT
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
