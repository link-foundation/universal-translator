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
text_1: db "0", 0
text_2: db "1", 0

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
    push 0
    pop rax
    leave
    ret
    %pop

ut_fn_make0:
    %push ut_fn_make0
    %define %$ut_fn_slot0 qword [rbp - 8]
    %define %$ut_fn_slot1 qword [rbp - 16]
    %define %$ut_fn_env qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$ut_fn_slot0, rdi
    mov %$ut_fn_slot1, rsi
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
    lea rdi, [text_1]
    mov rsi, 1
    call ut_bridge_text_value
    push rax
    push %$ut_fn_slot0
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$ut_fn_env
    lea rdi, [text_2]
    mov rsi, 1
    call ut_bridge_text_value
    push rax
    push %$ut_fn_slot1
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
    push %$ut_fn_env
    lea rdi, [text_1]
    mov rsi, 1
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push %$ut_fn_env
    lea rdi, [text_2]
    mov rsi, 1
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

make_adder:
    %push make_adder
    %define %$offset qword [rbp - 8]
    %define %$scale qword [rbp - 16]
    %define %$add qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$offset, rdi
    push 2
    pop rax
    mov %$scale, rax
    push %$offset
    push %$scale
    pop rsi
    pop rdi
    call ut_fn_make0
    push rax
    pop rax
    mov %$add, rax
    push %$add
    pop rax
    leave
    ret
    %pop

main:
    %push main
    %define %$add_six qword [rbp - 8]
    %define %$add_ten qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 3
    pop rdi
    call make_adder
    push rax
    pop rax
    mov %$add_six, rax
    push 5
    pop rdi
    call make_adder
    push rax
    pop rax
    mov %$add_ten, rax
    push %$add_six
    push 10
    pop rsi
    pop rdi
    call ut_fn_apply
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$add_ten
    push 10
    pop rsi
    pop rdi
    call ut_fn_apply
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$add_six
    push 20
    pop rsi
    pop rdi
    call ut_fn_apply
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
