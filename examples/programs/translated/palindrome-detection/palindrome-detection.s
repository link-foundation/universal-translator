# Check if a text reads the same in both directions

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "no"
text_1: .asciz "yes"
text_2: .asciz "\360\237\230\200a\360\237\230\200"
text_3: .asciz "\360\237\230\200ab"
text_4: .asciz ""

    .text
.type palindrome, @function
palindrome:
    .set palindrome.input, -8
    .set palindrome.size, -16
    .set palindrome.index, -24
    .set palindrome.first, -32
    .set palindrome.last, -40
    pushq %rbp
    movq %rsp, %rbp
    subq $48, %rsp
    movq %rdi, palindrome.input(%rbp)
# @types text text _ _ text text
    pushq palindrome.input(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rax
    movq %rax, palindrome.size(%rbp)
    pushq $0
    popq %rax
    movq %rax, palindrome.index(%rbp)
.Lpalindrome_L1:
    pushq palindrome.index(%rbp)
    pushq palindrome.size(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lpalindrome_L2
    pushq palindrome.input(%rbp)
    pushq palindrome.index(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_at
    pushq %rax
    popq %rax
    movq %rax, palindrome.first(%rbp)
    pushq palindrome.input(%rbp)
    pushq palindrome.size(%rbp)
    pushq palindrome.index(%rbp)
    popq %rcx
    popq %rax
    subq %rcx, %rax
    pushq %rax
    pushq $1
    popq %rcx
    popq %rax
    subq %rcx, %rax
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_at
    pushq %rax
    popq %rax
    movq %rax, palindrome.last(%rbp)
    pushq palindrome.first(%rbp)
    pushq palindrome.last(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    je .Lpalindrome_L3
    leaq text_0(%rip), %rdi
    movq $2, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lpalindrome_L4
.Lpalindrome_L3:
.Lpalindrome_L4:
    pushq palindrome.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, palindrome.index(%rbp)
    jmp .Lpalindrome_L1
.Lpalindrome_L2:
    leaq text_1(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    leave
    ret
.size palindrome, .-palindrome

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_2(%rip), %rdi
    movq $9, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call palindrome
    pushq %rax
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    leaq text_3(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call palindrome
    pushq %rax
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    leaq text_4(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rdi
    call palindrome
    pushq %rax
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

ut_bridge_text_scalar_at:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_at@PLT
    leave
    ret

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
