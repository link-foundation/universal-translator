    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz ""
text_1: .asciz "ha"
text_2: .asciz "*"

    .text
# Repeat a text a given number of times
.type repeat, @function
repeat:
    .set repeat.text, -8
    .set repeat.count, -16
    .set repeat.result, -24
    .set repeat.index, -32
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, repeat.text(%rbp)
    movq %rsi, repeat.count(%rbp)
# @types text text _ text _
    leaq text_0(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    movq %rax, repeat.result(%rbp)
    pushq $0
    popq %rax
    movq %rax, repeat.index(%rbp)
.Lrepeat_L1:
    pushq repeat.index(%rbp)
    pushq repeat.count(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lrepeat_L2
    pushq repeat.result(%rbp)
    pushq repeat.text(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_join_text
    pushq %rax
    popq %rax
    movq %rax, repeat.result(%rbp)
    pushq repeat.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, repeat.index(%rbp)
    jmp .Lrepeat_L1
.Lrepeat_L2:
    pushq repeat.result(%rbp)
    popq %rax
    leave
    ret
.size repeat, .-repeat

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_1(%rip), %rdi
    movq $2, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $5
    popq %rsi
    popq %rdi
    call repeat
    pushq %rax
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    leaq text_2(%rip), %rdi
    movq $1, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $3
    popq %rsi
    popq %rdi
    call repeat
    pushq %rax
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
