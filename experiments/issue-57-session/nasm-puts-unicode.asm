global main
extern puts

section .rodata
message: db 'café,', " world", 0x00, "ignored"

section .text
main:
    push rbp
    mov rbp, rsp
    lea rdi, [rel message]
    call puts wrt ..plt
    xor eax, eax
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
