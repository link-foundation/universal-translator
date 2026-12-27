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
print_newline:
  push rbp
  mov rbp, rsp
  and rsp, -16
  mov edi, 10
  call putchar wrt ..plt
  leave
  ret
new_array:
  push rbp
  mov rbp, rsp
  and rsp, -16
  push rdi
  push rsi
  add rdi, 1
  mov esi, 8
  call calloc wrt ..plt
  pop rdx
  pop rcx
  mov [rax], rcx
  add rax, 8
  test rdx, rdx
  jz .done
.fill:
  test rcx, rcx
  jz .done
  dec rcx
  mov [rax + rcx * 8], rdx
  jmp .fill
.done:
  leave
  ret
section .note.GNU-stack noalloc noexec nowrite progbits
