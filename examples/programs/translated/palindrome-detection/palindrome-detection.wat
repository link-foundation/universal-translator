;; Check if a text reads the same in both directions

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "text_scalar_at" (func $ut.text_scalar_at (param i64 i64) (result i64)))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "no")
  (data (i32.const 2) "yes")
  (data (i32.const 5) "\F0\9F\98\80a\F0\9F\98\80")
  (data (i32.const 14) "\F0\9F\98\80ab")
  (data (i32.const 20) "")

  (func $palindrome (param $input i64) (result i64)
    ;; @types text text _ _ text text
    (local $size i64)
    (local $index i64)
    (local $first i64)
    (local $last i64)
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
    block $L4
    block $L3
    block $L1
    block $start
    local.get $.pc
    br_table $start $L1 $L3 $L4 $L2 $start
    end ;; start
    local.get $input
    call $ut.text_scalar_length
    local.set $size
    i64.const 0
    local.set $index
    end ;; L1
    local.get $index
    local.get $size
    i64.ge_s
    br_if $L2
    local.get $input
    local.get $index
    call $ut.text_scalar_at
    local.set $first
    local.get $input
    local.get $size
    local.get $index
    i64.sub
    i64.const 1
    i64.sub
    call $ut.text_scalar_at
    local.set $last
    local.get $first
    local.get $last
    i64.eq
    br_if $L3
    i32.const 0
    i32.const 2
    call $ut.text_value
    return
    br $L4
    end ;; L3
    end ;; L4
    local.get $index
    i64.const 1
    i64.add
    local.set $index
    i32.const 1
    local.set $.pc
    br $dispatch
    end ;; L2
    i32.const 2
    i32.const 3
    call $ut.text_value
    return
    end ;; dispatch
    unreachable
  )

  (func $main (export "main")
    i32.const 5
    i32.const 9
    call $ut.text_value
    call $palindrome
    call $ut.print_text_value
    call $print_newline
    i32.const 14
    i32.const 6
    call $ut.text_value
    call $palindrome
    call $ut.print_text_value
    call $print_newline
    i32.const 20
    i32.const 0
    call $ut.text_value
    call $palindrome
    call $ut.print_text_value
    call $print_newline
    return
  )
)
