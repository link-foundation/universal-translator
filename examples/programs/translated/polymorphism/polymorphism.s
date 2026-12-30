    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "tag"
text_1: .asciz ".side"
text_2: .asciz ".width"
text_3: .asciz ".height"
text_4: .asciz "missing method"

    .text
.type ut_obj_new537175617265, @function
ut_obj_new537175617265:
    .set ut_obj_new537175617265.side, -8
    .set ut_obj_new537175617265.ut_obj_self, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_new537175617265.side(%rbp)
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, ut_obj_new537175617265.ut_obj_self(%rbp)
    pushq ut_obj_new537175617265.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $0
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new537175617265.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_obj_new537175617265.side(%rbp)
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new537175617265.ut_obj_self(%rbp)
    popq %rax
    leave
    ret
.size ut_obj_new537175617265, .-ut_obj_new537175617265

.type ut_obj_body0r61726561, @function
ut_obj_body0r61726561:
    .set ut_obj_body0r61726561.ut_obj_self, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_body0r61726561.ut_obj_self(%rbp)
    pushq ut_obj_body0r61726561.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq ut_obj_body0r61726561.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_body0r61726561, .-ut_obj_body0r61726561

.type ut_obj_new52656374616e676c65, @function
ut_obj_new52656374616e676c65:
    .set ut_obj_new52656374616e676c65.width, -8
    .set ut_obj_new52656374616e676c65.height, -16
    .set ut_obj_new52656374616e676c65.ut_obj_self, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, ut_obj_new52656374616e676c65.width(%rbp)
    movq %rsi, ut_obj_new52656374616e676c65.height(%rbp)
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, ut_obj_new52656374616e676c65.ut_obj_self(%rbp)
    pushq ut_obj_new52656374616e676c65.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $1
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new52656374616e676c65.ut_obj_self(%rbp)
    leaq text_2(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_obj_new52656374616e676c65.width(%rbp)
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new52656374616e676c65.ut_obj_self(%rbp)
    leaq text_3(%rip), %rdi
    movq $7, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_obj_new52656374616e676c65.height(%rbp)
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new52656374616e676c65.ut_obj_self(%rbp)
    popq %rax
    leave
    ret
.size ut_obj_new52656374616e676c65, .-ut_obj_new52656374616e676c65

.type ut_obj_body1r61726561, @function
ut_obj_body1r61726561:
    .set ut_obj_body1r61726561.ut_obj_self, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_body1r61726561.ut_obj_self(%rbp)
    pushq ut_obj_body1r61726561.ut_obj_self(%rbp)
    leaq text_2(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq ut_obj_body1r61726561.ut_obj_self(%rbp)
    leaq text_3(%rip), %rdi
    movq $7, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_body1r61726561, .-ut_obj_body1r61726561

.type ut_obj_call61726561, @function
ut_obj_call61726561:
    .set ut_obj_call61726561.ut_obj_self, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_call61726561.ut_obj_self(%rbp)
    pushq ut_obj_call61726561.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_obj_call61726561_L1
    pushq ut_obj_call61726561.ut_obj_self(%rbp)
    popq %rdi
    call ut_obj_body0r61726561
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_obj_call61726561_L2
.Lut_obj_call61726561_L1:
.Lut_obj_call61726561_L2:
    pushq ut_obj_call61726561.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq $1
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_obj_call61726561_L3
    pushq ut_obj_call61726561.ut_obj_self(%rbp)
    popq %rdi
    call ut_obj_body1r61726561
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_obj_call61726561_L4
.Lut_obj_call61726561_L3:
.Lut_obj_call61726561_L4:
    pushq ut_obj_call61726561.ut_obj_self(%rbp)
    leaq text_4(%rip), %rdi
    movq $14, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_call61726561, .-ut_obj_call61726561

.type show_area, @function
show_area:
    .set show_area.shape, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, show_area.shape(%rbp)
    pushq show_area.shape(%rbp)
    popq %rdi
    call ut_obj_call61726561
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leave
    ret
.size show_area, .-show_area

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    pushq $4
    popq %rdi
    call ut_obj_new537175617265
    pushq %rax
    popq %rdi
    call show_area
    pushq $4
    pushq $5
    popq %rsi
    popq %rdi
    call ut_obj_new52656374616e676c65
    pushq %rax
    popq %rdi
    call show_area
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_map_create:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_create@PLT
    leave
    ret

ut_bridge_map_get:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_get@PLT
    leave
    ret

ut_bridge_map_set:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_set@PLT
    leave
    ret

ut_bridge_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_value@PLT
    leave
    ret

print_integer:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq integer_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_text:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_newline:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    leaq newline_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

    .section .note.GNU-stack,"",@progbits
