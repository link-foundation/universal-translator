# Print each line of a UTF-8 file.

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "input.txt"

    .text
.type main, @function
main:
    .set main.lines, -8
    .set main.index, -16
    .set main.line, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
# @types _ array<text> _ text
    leaq text_0(%rip), %rdi
    movq $9, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call ut_bridge_read_file_lines
    pushq %rax
    popq %rax
    movq %rax, main.lines(%rbp)
    pushq $0
    popq %rax
    movq %rax, main.index(%rbp)
.Lmain_L1:
    pushq main.index(%rbp)
    pushq main.lines(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lmain_L2
    pushq main.lines(%rbp)
    pushq main.index(%rbp)
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, main.line(%rbp)
    pushq main.line(%rbp)
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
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

ut_bridge_read_file_lines:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_read_file_lines@PLT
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
