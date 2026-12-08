(module
  (import "env" "print_text" (func $write (param i32 i32)))
  (memory (export "memory") 1)
  (data (i32.const 16) "Goodbye, World!")
  (func (export "main")
    i32.const 16
    i32.const 15
    call $write
  )
)
