(module
  (import "env" "print_integer" (func $print (param i32)))
  (import "env" "print_newline" (func $newline))
  (func $line (param i32)
    local.get 0
    call $print
    call $newline)
  (func (export "main")
    i32.const -2147483648
    i32.const 1
    i32.sub
    call $line
    i32.const 2147483647
    i32.const -1
    i32.sub
    call $line
    i32.const 2147483647
    i32.const 2147483647
    i32.mul
    call $line
    i32.const -2147483648
    i32.const -1
    i32.mul
    call $line
    i32.const -1
    i32.const -1
    i32.mul
    call $line
    i32.const -7
    i32.const 13
    i32.mul
    call $line
    i32.const -7
    i32.const -13
    i32.mul
    call $line
    i32.const 19
    i32.const -2147483648
    i32.mul
    call $line
    i32.const 23
    i32.const 0
    i32.mul
    call $line
    i32.const -1
    i32.const -17
    i32.and
    call $line
    i32.const -1
    i32.const 0
    i32.and
    call $line
    i32.const -2147483648
    i32.const -2147483647
    i32.and
    call $line
    i32.const 1073741827
    i32.const -5
    i32.and
    call $line
    i32.const -17
    i32.const 23
    i32.and
    call $line))
