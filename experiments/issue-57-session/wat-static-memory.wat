(module
  (import "env" "print_text" (func $display (param i32 i32)))
  (import "env" "print_newline" (func $finish))
  (memory (export "memory") 1 1)
  (data (i32.const 16) "café\00?")
  (data (i32.const 22) "!🌍")
  (func (export "main")
    i32.const 16
    i32.const 11
    call $display
    call $finish
  )
)
