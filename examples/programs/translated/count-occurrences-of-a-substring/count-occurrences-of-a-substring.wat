;; Count non-overlapping occurrences of a substring

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "text_scalar_slice" (func $ut.text_scalar_slice (param i64 i64 i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "\F0\9F\98\80a\F0\9F\98\80a\F0\9F\98\80")
  (data (i32.const 14) "\F0\9F\98\80a")
  (data (i32.const 19) "aaaaa")
  (data (i32.const 24) "aa")
  (data (i32.const 26) "\F0\9F\98\80")
  (data (i32.const 30) "")

  (func $occurrences (param $haystack i64) (param $needle i64) (result i64)
    ;; @types _ text text _ _ _ _
    (local $width i64)
    (local $count i64)
    (local $index i64)
    (local $size i64)
    (local $.pc i32)
    i64.const -9223372036854775808
    drop
    i32.const 2
    drop
    i32.const 1
    drop
    i32.const 2
    drop
    loop $dispatch
    block $L4
    block $L6
    block $L5
    block $L3
    block $L2
    block $L1
    block $start
    local.get $.pc
    br_table $start $L1 $L2 $L3 $L5 $L6 $L4 $start
    end ;; start
    local.get $needle
    call $ut.text_scalar_length
    local.set $width
    local.get $width
    i64.const 0
    i64.ne
    br_if $L1
    i64.const 0
    return
    br $L2
    end ;; L1
    end ;; L2
    i64.const 0
    local.set $count
    i64.const 0
    local.set $index
    local.get $haystack
    call $ut.text_scalar_length
    local.set $size
    end ;; L3
    local.get $index
    local.get $width
    i64.add
    local.get $size
    i64.gt_s
    br_if $L4
    local.get $haystack
    local.get $index
    local.get $index
    local.get $width
    i64.add
    call $ut.text_scalar_slice
    local.get $needle
    i64.ne
    br_if $L5
    local.get $count
    i64.const 1
    i64.add
    local.set $count
    local.get $index
    local.get $width
    i64.add
    local.set $index
    br $L6
    end ;; L5
    local.get $index
    i64.const 1
    i64.add
    local.set $index
    end ;; L6
    i32.const 3
    local.set $.pc
    br $dispatch
    end ;; L4
    local.get $count
    return
    end ;; dispatch
    unreachable
  )

  (func $main (export "main")
    i32.const 0
    i32.const 14
    call $ut.text_value
    i32.const 14
    i32.const 5
    call $ut.text_value
    call $occurrences
    call $print_integer
    call $print_newline
    i32.const 19
    i32.const 5
    call $ut.text_value
    i32.const 24
    i32.const 2
    call $ut.text_value
    call $occurrences
    call $print_integer
    call $print_newline
    i32.const 26
    i32.const 4
    call $ut.text_value
    i32.const 30
    i32.const 0
    call $ut.text_value
    call $occurrences
    call $print_integer
    call $print_newline
    return
  )
)
