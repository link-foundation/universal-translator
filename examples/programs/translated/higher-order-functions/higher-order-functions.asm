default rel
extern printf
extern ut_host_map_create
extern ut_host_map_get
extern ut_host_map_set
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "tag", 0

section .text
ut_fn_apply:
    %push ut_fn_apply
    %define %$ut_fn_env qword [rbp - 8]
    %define %$ut_fn_arg qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_fn_env, rdi
    mov %$ut_fn_arg, rsi
    push %$ut_fn_env
    lea rdi, [text_0]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L1
    push %$ut_fn_env
    push %$ut_fn_arg
    pop rsi
    pop rdi
    call ut_fn_eval0
    push rax
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push %$ut_fn_env
    lea rdi, [text_0]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push 1
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L3
    push %$ut_fn_arg
    pop rdi
    call double
    push rax
    pop rax
    leave
    ret
    jmp .L4
.L3:
.L4:
    push 0
    pop rax
    leave
    ret
    %pop

ut_fn_make0:
    %push ut_fn_make0
    %define %$ut_fn_env qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_bridge_map_create
    push rax
    pop rax
    mov %$ut_fn_env, rax
    push %$ut_fn_env
    lea rdi, [text_0]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    push 0
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$ut_fn_env
    pop rax
    leave
    ret
    %pop

ut_fn_make1:
    %push ut_fn_make1
    %define %$ut_fn_env qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_bridge_map_create
    push rax
    pop rax
    mov %$ut_fn_env, rax
    push %$ut_fn_env
    lea rdi, [text_0]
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
    push %$ut_fn_env
    pop rax
    leave
    ret
    %pop

ut_fn_eval0:
    %push ut_fn_eval0
    %define %$ut_fn_env qword [rbp - 8]
    %define %$value qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_fn_env, rdi
    mov %$value, rsi
    push %$value
    push 3
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

double:
    %push double
    %define %$value qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$value, rdi
    push %$value
    push 2
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

apply_twice:
    %push apply_twice
    %define %$callback qword [rbp - 8]
    %define %$value qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$callback, rdi
    mov %$value, rsi
    push %$callback
    push %$callback
    push %$value
    pop rsi
    pop rdi
    call ut_fn_apply
    push rax
    pop rsi
    pop rdi
    call ut_fn_apply
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    %define %$operation qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_fn_make1
    push rax
    pop rax
    mov %$operation, rax
    push %$operation
    push 7
    pop rsi
    pop rdi
    call apply_twice
    push rax
    pop rdi
    call print_integer
    call print_newline
    call ut_fn_make0
    push rax
    push 7
    pop rsi
    pop rdi
    call apply_twice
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
