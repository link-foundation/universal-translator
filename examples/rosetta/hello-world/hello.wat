(module
  (import "env" "print_text" (func $print (param i32 i32)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 16) "Hello world?")
  (data (i32.const 27) "!")
  (func (export "main")
    i32.const 16
    i32.const 12
    call $print
    call $newline
  )
)
