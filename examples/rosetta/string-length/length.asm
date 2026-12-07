default rel
global main
extern printf
extern ut_host_text_value
extern ut_host_text_scalar_length
extern ut_host_text_utf8_length

section .rodata
text_7: db "m", 195, 184, 195, 184, "se", 0
text_3: db 240, 157, 148, 152, 240, 157, 148, 171, 240, 157, 148, 166, 240, 157, 148, 160, 240, 157, 148, 172, 240, 157, 148, 161, 240, 157, 148, 162, 0
text_8: db "J", 204, 178, "o", 204, 178, "s", 204, 178, "e", 204, 129, 204, 178, 0
text_0: db "", 0
number_format: db "%lld", 0
line_break: db 10, 0

section .text
main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_7]
    mov rsi, 7
    call ut_bridge_text_value
    push rax
    pop rdi
    call report
    lea rdi, [text_3]
    mov rsi, 28
    call ut_bridge_text_value
    push rax
    pop rdi
    call report
    lea rdi, [text_8]
    mov rsi, 14
    call ut_bridge_text_value
    push rax
    pop rdi
    call report
    lea rdi, [text_0]
    mov rsi, 0
    call ut_bridge_text_value
    push rax
    pop rdi
    call report
    xor eax, eax
    leave
    ret
    %pop

report:
    %push report
    %define %$sample qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$sample, rdi
; @types _ text
    push %$sample
    pop rdi
    call ut_bridge_text_scalar_length
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$sample
    pop rdi
    call ut_bridge_text_utf8_length
    push rax
    pop rdi
    call print_integer
    call print_newline
    leave
    ret
    %pop

ut_bridge_text_value:
    jmp ut_host_text_value wrt ..plt
ut_bridge_text_scalar_length:
    jmp ut_host_text_scalar_length wrt ..plt
ut_bridge_text_utf8_length:
    jmp ut_host_text_utf8_length wrt ..plt

print_integer:
    mov rsi, rdi
    lea rdi, [number_format]
    xor eax, eax
    jmp printf wrt ..plt
print_newline:
    lea rdi, [line_break]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
