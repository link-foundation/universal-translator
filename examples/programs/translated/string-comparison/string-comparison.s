# Compare texts in Unicode scalar order

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "\360\237\230\200"
text_1: .asciz "\356\200\200"
text_2: .asciz "cat"
text_3: .asciz "catalog"
text_4: .asciz "caf\303\251"
text_5: .asciz "\303\251"
text_6: .asciz "e\314\201"

    .text
.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_0(%rip), %rdi
    movq $4, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_1(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_compare
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_2(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_3(%rip), %rdi
    movq $7, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_compare
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_4(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_4(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_compare
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_5(%rip), %rdi
    movq $2, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_6(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_compare
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_text_scalar_compare:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_compare@PLT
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
