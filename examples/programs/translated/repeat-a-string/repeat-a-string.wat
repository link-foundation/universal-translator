(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "join_text" (func $ut.join_text (param i64 i64) (result i64)))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "")
  (data (i32.const 0) "ha")
  (data (i32.const 2) "*")

  ;; Repeat a text a given number of times
  (func $repeat (param $text i64) (param $count i64) (result i64)
    ;; @types text text _ text _
    (local $result i64)
    (local $index i64)
    (local $.pc i32)
    i64.const -9223372036854775808
    drop
    i32.const 2
    drop
    i32.const 0
    drop
    i32.const 1
    drop
    loop $dispatch
    block $L2
    block $L1
    block $start
    local.get $.pc
    br_table $start $L1 $L2 $start
    end ;; start
    i32.const 0
    i32.const 0
    call $ut.text_value
    local.set $result
    i64.const 0
    local.set $index
    end ;; L1
    local.get $index
    local.get $count
    i64.ge_s
    br_if $L2
    local.get $result
    local.get $text
    call $ut.join_text
    local.set $result
    local.get $index
    i64.const 1
    i64.add
    local.set $index
    i32.const 1
    local.set $.pc
    br $dispatch
    end ;; L2
    local.get $result
    return
    end ;; dispatch
    unreachable
  )

  (func $main (export "main")
    i32.const 0
    i32.const 2
    call $ut.text_value
    i64.const 5
    call $repeat
    call $ut.print_text_value
    call $print_newline
    i32.const 2
    i32.const 1
    call $ut.text_value
    i64.const 3
    call $repeat
    call $ut.print_text_value
    call $print_newline
    return
  )
)
