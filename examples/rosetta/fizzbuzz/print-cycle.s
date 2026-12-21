.globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
combined: .asciz "FizzBuzz"
three: .asciz "Fizz"
five: .asciz "Buzz"
    .text
    .type main, @function
main:
    .set main.item, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $1
    popq %rax
    movq %rax, main.item(%rbp)
.Lmain_guard:
    pushq main.item(%rbp)
    pushq $100
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Lmain_done
    pushq main.item(%rbp)
    pushq $5
    popq %rcx
    popq %rax
    cqto
    idivq %rcx
    movq %rdx, %rax
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lmain_ordinary
    pushq main.item(%rbp)
    pushq $3
    popq %rcx
    popq %rax
    cqto
    idivq %rcx
    movq %rdx, %rax
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lmain_buzz
    leaq combined(%rip), %rdi
    call print_text
    jmp .Lmain_finish_five
.Lmain_buzz:
    leaq five(%rip), %rdi
    call print_text
.Lmain_finish_five:
    jmp .Lmain_advance
.Lmain_ordinary:
    pushq main.item(%rbp)
    pushq $3
    popq %rcx
    popq %rax
    cqto
    idivq %rcx
    movq %rdx, %rax
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lmain_digits
    leaq three(%rip), %rdi
    call print_text
    jmp .Lmain_finish_ordinary
.Lmain_digits:
    pushq main.item(%rbp)
    popq %rdi
    call print_integer
.Lmain_finish_ordinary:
.Lmain_advance:
    call print_newline
    pushq main.item(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.item(%rbp)
    jmp .Lmain_guard
.Lmain_done:
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq integer_format(%rip), %rdi
    jmp print
print_text:
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    jmp print
print_newline:
    leaq newline_format(%rip), %rdi
print:
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
