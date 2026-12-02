# Copy the entire input file to a new file without changing its bytes.

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "input.txt"
text_1: .asciz "output.txt"

    .text
.type main, @function
main:
    .set main.contents, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
# @types _ text
    leaq text_0(%rip), %rdi
    movq $9, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call ut_bridge_read_file
    pushq %rax
    popq %rax
    movq %rax, main.contents(%rbp)
    leaq text_1(%rip), %rdi
    movq $10, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq main.contents(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_write_file
    pushq %rax
    addq $8, %rsp
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_read_file:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_read_file@PLT
    leave
    ret

ut_bridge_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_value@PLT
    leave
    ret

ut_bridge_write_file:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_write_file@PLT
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
