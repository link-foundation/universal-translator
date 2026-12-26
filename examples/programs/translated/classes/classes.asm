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
text_1: db ".value", 0
text_2: db "missing method", 0

section .text
ut_obj_new436f756e746572:
    %push ut_obj_new436f756e746572
    %define %$value qword [rbp - 8]
    %define %$ut_obj_self qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$value, rdi
    call ut_bridge_map_create
    push rax
    pop rax
    mov %$ut_obj_self, rax
    push %$ut_obj_self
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
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    push %$value
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$ut_obj_self
    pop rax
    leave
    ret
    %pop

ut_obj_body0v696e637265617365:
    %push ut_obj_body0v696e637265617365
    %define %$ut_obj_self qword [rbp - 8]
    %define %$amount qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    mov %$amount, rsi
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push %$amount
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push 0
    pop rax
    leave
    ret
    %pop

ut_obj_body0r72656164:
    %push ut_obj_body0r72656164
    %define %$ut_obj_self qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    pop rax
    leave
    ret
    %pop

ut_obj_call696e637265617365:
    %push ut_obj_call696e637265617365
    %define %$ut_obj_self qword [rbp - 8]
    %define %$ut_obj_arg1 qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    mov %$ut_obj_arg1, rsi
    push %$ut_obj_self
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
    push %$ut_obj_self
    push %$ut_obj_arg1
    pop rsi
    pop rdi
    call ut_obj_body0v696e637265617365
    push rax
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push %$ut_obj_self
    lea rdi, [text_2]
    mov rsi, 14
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    pop rax
    leave
    ret
    %pop

ut_obj_call72656164:
    %push ut_obj_call72656164
    %define %$ut_obj_self qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    push %$ut_obj_self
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
    push %$ut_obj_self
    pop rdi
    call ut_obj_body0r72656164
    push rax
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push %$ut_obj_self
    lea rdi, [text_2]
    mov rsi, 14
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    %define %$first qword [rbp - 8]
    %define %$second qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    push 3
    pop rdi
    call ut_obj_new436f756e746572
    push rax
    pop rax
    mov %$first, rax
    push 7
    pop rdi
    call ut_obj_new436f756e746572
    push rax
    pop rax
    mov %$second, rax
    push %$first
    push 2
    pop rsi
    pop rdi
    call ut_obj_call696e637265617365
    push rax
    add rsp, 8
    push %$first
    pop rdi
    call ut_obj_call72656164
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$second
    pop rdi
    call ut_obj_call72656164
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
