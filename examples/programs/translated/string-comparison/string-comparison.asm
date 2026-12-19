; Compare texts in Unicode scalar order

default rel
extern printf
extern ut_host_text_scalar_compare
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db 240, 159, 152, 128, 0
text_1: db 238, 128, 128, 0
text_2: db "cat", 0
text_3: db "catalog", 0
text_4: db "caf", 195, 169, 0
text_5: db 195, 169, 0
text_6: db "e", 204, 129, 0

section .text
main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_0]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    lea rdi, [text_1]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_compare
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_2]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    lea rdi, [text_3]
    mov rsi, 7
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_compare
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_4]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    lea rdi, [text_4]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_compare
    push rax
    pop rdi
    call print_integer
    call print_newline
    lea rdi, [text_5]
    mov rsi, 2
    call ut_bridge_text_value
    push rax
    lea rdi, [text_6]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_text_scalar_compare
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_text_scalar_compare:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_scalar_compare wrt ..plt
    leave
    ret

ut_bridge_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_value wrt ..plt
    leave
    ret

print_integer:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [integer_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_text:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [text_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_newline:
    push rbp
    mov rbp, rsp
    and rsp, -16
    lea rdi, [newline_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
