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
text_1: db ".side", 0
text_2: db ".width", 0
text_3: db ".height", 0
text_4: db "missing method", 0

section .text
ut_obj_new537175617265:
    %push ut_obj_new537175617265
    %define %$side qword [rbp - 8]
    %define %$ut_obj_self qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$side, rdi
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
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    push %$side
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

ut_obj_body0r61726561:
    %push ut_obj_body0r61726561
    %define %$ut_obj_self qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 5
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push %$ut_obj_self
    lea rdi, [text_1]
    mov rsi, 5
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
    pop rax
    leave
    ret
    %pop

ut_obj_new52656374616e676c65:
    %push ut_obj_new52656374616e676c65
    %define %$width qword [rbp - 8]
    %define %$height qword [rbp - 16]
    %define %$ut_obj_self qword [rbp - 24]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    mov %$width, rdi
    mov %$height, rsi
    call ut_bridge_map_create
    push rax
    pop rax
    mov %$ut_obj_self, rax
    push %$ut_obj_self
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
    push %$ut_obj_self
    lea rdi, [text_2]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    push %$width
    pop rdx
    pop rsi
    pop rdi
    call ut_bridge_map_set
    push rax
    add rsp, 8
    push %$ut_obj_self
    lea rdi, [text_3]
    mov rsi, 7
    call ut_bridge_text_value
    push rax
    push %$height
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

ut_obj_body1r61726561:
    %push ut_obj_body1r61726561
    %define %$ut_obj_self qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_obj_self, rdi
    push %$ut_obj_self
    lea rdi, [text_2]
    mov rsi, 6
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_map_get
    push rax
    push %$ut_obj_self
    lea rdi, [text_3]
    mov rsi, 7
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
    pop rax
    leave
    ret
    %pop

ut_obj_call61726561:
    %push ut_obj_call61726561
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
    call ut_obj_body0r61726561
    push rax
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push %$ut_obj_self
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
    push %$ut_obj_self
    pop rdi
    call ut_obj_body1r61726561
    push rax
    pop rax
    leave
    ret
    jmp .L4
.L3:
.L4:
    push %$ut_obj_self
    lea rdi, [text_4]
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

show_area:
    %push show_area
    %define %$shape qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$shape, rdi
    push %$shape
    pop rdi
    call ut_obj_call61726561
    push rax
    pop rdi
    call print_integer
    call print_newline
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    push 4
    pop rdi
    call ut_obj_new537175617265
    push rax
    pop rdi
    call show_area
    push 4
    push 5
    pop rsi
    pop rdi
    call ut_obj_new52656374616e676c65
    push rax
    pop rdi
    call show_area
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
