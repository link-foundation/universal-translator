# Read and print one line supplied on standard input.

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"

    .text
.type main, @function
main:
    .set main.line, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
# @types _ text
    call ut_bridge_read_line
    pushq %rax
    popq %rax
    movq %rax, main.line(%rbp)
    pushq main.line(%rbp)
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_print_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_print_text_value@PLT
    leave
    ret

ut_bridge_read_line:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_read_line@PLT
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
