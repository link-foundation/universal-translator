default rel
extern printf
extern ut_host_absolute_integer
extern ut_host_text_utf16_length
extern ut_host_text_value
extern malloc
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "a", 240, 159, 152, 128, 0

section .text
main:
    %push main
    %define %$signed_value qword [rbp - 8]
    %define %$items qword [rbp - 16]
    %define %$text qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
; @types _ _ _ text
; Find an absolute value and count the elements of an array and a string.
    push -4
    pop rax
    mov %$signed_value, rax
    push 3
    push 0
    pop rsi
    pop rdi
    call new_array
    push rax
    push qword [rsp]
    push 0
    push 1
    pop rdx
    pop rcx
    pop rax
    mov [rax + rcx * 8], rdx
    push qword [rsp]
    push 1
    push 2
    pop rdx
    pop rcx
    pop rax
    mov [rax + rcx * 8], rdx
    push qword [rsp]
    push 2
    push 3
    pop rdx
    pop rcx
    pop rax
    mov [rax + rcx * 8], rdx
    pop rax
    mov %$items, rax
    lea rdi, [text_0]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    pop rax
    mov %$text, rax
    push %$signed_value
    pop rdi
    call ut_bridge_absolute_integer
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$items
    pop rax
    push qword [rax - 8]
    pop rdi
    call print_integer
    call print_newline
    push %$text
    pop rdi
    call ut_bridge_text_utf16_length
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

new_array:
    push rbp
    mov rbp, rsp
    and rsp, -16
    push rdi
    push rsi
    lea rdi, [rdi * 8 + 8]
    call malloc wrt ..plt
    pop rsi
    pop rdi
    mov [rax], rdi
    add rax, 8
    xor ecx, ecx
.fill:
    cmp rcx, rdi
    jge .done
    mov [rax + rcx * 8], rsi
    inc rcx
    jmp .fill
.done:
    leave
    ret

ut_bridge_absolute_integer:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_absolute_integer wrt ..plt
    leave
    ret

ut_bridge_text_utf16_length:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_utf16_length wrt ..plt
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
