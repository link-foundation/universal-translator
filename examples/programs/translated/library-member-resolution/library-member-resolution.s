    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "a\360\237\230\200"

    .text
.type main, @function
main:
    .set main.signed_value, -8
    .set main.items, -16
    .set main.text, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
# @types _ _ _ text
# Find an absolute value and count the elements of an array and a string.
    pushq $-4
    popq %rax
    movq %rax, main.signed_value(%rbp)
    pushq $3
    pushq $0
    popq %rsi
    popq %rdi
    call new_array
    pushq %rax
    pushq (%rsp)
    pushq $0
    pushq $1
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq (%rsp)
    pushq $1
    pushq $2
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq (%rsp)
    pushq $2
    pushq $3
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    popq %rax
    movq %rax, main.items(%rbp)
    leaq text_0(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rax
    movq %rax, main.text(%rbp)
    pushq main.signed_value(%rbp)
    popq %rdi
    call ut_bridge_absolute_integer
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.items(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.text(%rbp)
    popq %rdi
    call ut_bridge_text_utf16_length
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

new_array:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    pushq %rdi
    pushq %rsi
    leaq 8(,%rdi,8), %rdi
    call malloc@PLT
    popq %rsi
    popq %rdi
    movq %rdi, (%rax)
    addq $8, %rax
    xorl %ecx, %ecx
.Lnew_array_fill:
    cmpq %rdi, %rcx
    jge .Lnew_array_done
    movq %rsi, (%rax,%rcx,8)
    incq %rcx
    jmp .Lnew_array_fill
.Lnew_array_done:
    leave
    ret

ut_bridge_absolute_integer:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_absolute_integer@PLT
    leave
    ret

ut_bridge_text_utf16_length:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_utf16_length@PLT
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
