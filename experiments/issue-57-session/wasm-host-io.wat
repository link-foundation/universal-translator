(module
  (import "env" "text_value" (func $text (param i32 i32) (result i64)))
  (import "env" "read_file" (func $read (param i64) (result i64)))
  (import "env" "read_line" (func $line (result i64)))
  (import "env" "write_file" (func $write (param i64 i64) (result i64)))
  (import "env" "join_text" (func $join (param i64 i64) (result i64)))
  (import "env" "show_integer" (func $show (param i64) (result i64)))
  (import "env" "print_text_value" (func $print (param i64)))
  (memory (export "memory") 1)
  (data (i32.const 16) "input.txtoutput.txt|")
  (func (export "main") (local $contents i64)
    i32.const 16
    i32.const 9
    call $text
    call $read
    local.set $contents

    i32.const 25
    i32.const 10
    call $text
    call $line
    call $write
    call $show
    call $print

    i32.const 25
    i32.const 10
    call $text
    call $read
    i32.const 35
    i32.const 1
    call $text
    call $join
    local.get $contents
    call $join
    call $print
    i64.const -3
    call $show
    call $print))
