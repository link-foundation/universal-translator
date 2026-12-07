(module
  (import "env" "print_integer" (func $print (param i32)))
  (import "env" "print_newline" (func $newline))
  (func (export "wasm_i32_add"))
  (func (export "main")
    i32.const 2147483647
    i32.const 1
    i32.add
    call $print
    call $newline
    i32.const -2147483648
    i32.const -1
    i32.add
    call $print
    call $newline
    i32.const -2147483648
    i32.const -2147483648
    i32.add
    call $print
    call $newline
    i32.const 2147483647
    i32.const 2147483647
    i32.add
    call $print
    call $newline
    i32.const -2147483648
    i32.const 2147483647
    i32.add
    call $print
    call $newline
    i32.const 20
    i32.const 22
    i32.add
    call $print
    call $newline))
