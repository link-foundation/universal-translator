global main

section .text
main:
    push rbp
    mov rbp, rsp
    xor eax, eax
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
