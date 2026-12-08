    .globl main
    .section .rodata
text_7: .asciz "m\303\270\303\270se"
text_3: .asciz "\360\235\224\230\360\235\224\253\360\235\224\246\360\235\224\240\360\235\224\254\360\235\224\241\360\235\224\242"
text_8: .asciz "J\314\262o\314\262s\314\262e\314\201\314\262"
text_0: .asciz ""
number_format: .asciz "%lld"
line_break: .asciz "\n"

    .text
.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_7(%rip), %rdi
    movq $7, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call report
    leaq text_3(%rip), %rdi
    movq $28, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call report
    leaq text_8(%rip), %rdi
    movq $14, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call report
    leaq text_0(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call report
    xorl %eax, %eax
    leave
    ret
.size main, .-main

.type report, @function
report:
    .set report.sample, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, report.sample(%rbp)
# @types _ text
    pushq report.sample(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq report.sample(%rbp)
    popq %rdi
    call ut_bridge_text_utf8_length
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leave
    ret
.size report, .-report

ut_bridge_text_value:
    jmp ut_host_text_value@PLT
ut_bridge_text_scalar_length:
    jmp ut_host_text_scalar_length@PLT
ut_bridge_text_utf8_length:
    jmp ut_host_text_utf8_length@PLT

print_integer:
    movq %rdi, %rsi
    leaq number_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT
print_newline:
    leaq line_break(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
