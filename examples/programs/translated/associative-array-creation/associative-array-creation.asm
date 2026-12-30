default rel
extern printf
extern ut_host_map_create
extern ut_host_map_get
extern ut_host_map_set
extern ut_host_map_size
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "blue", 0
text_1: db "red", 0

section .text
main:
    %push main
    %define %$colors qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_bridge_map_create
    push rax
    pop rax
    mov %$colors, rax
    push %$colors
    lea rdi, [text_0]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    push 2
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$colors
    lea rdi, [text_1]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    push 1
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$colors
    lea rdi, [text_0]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    push 3
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$colors
    pop rdi
    call ut_bridge_map_size
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$colors
    lea rdi, [text_0]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_map_create:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_map_create wrt ..plt
    leave
    ret

ut_bridge_map_get:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_map_get wrt ..plt
    leave
    ret

ut_bridge_map_set:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_map_set wrt ..plt
    leave
    ret

ut_bridge_map_size:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_map_size wrt ..plt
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
