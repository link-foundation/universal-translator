(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "map_create" (func $ut.map_create (result i64)))
  (import "env" "map_get" (func $ut.map_get (param i64 i64) (result i64)))
  (import "env" "map_set" (func $ut.map_set (param i64 i64 i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "tag")
  (data (i32.const 3) "0")
  (data (i32.const 4) "1")

  (func $ut_fn_apply (param $ut_fn_env i64) (param $ut_fn_arg i64) (result i64)
    block $L6
    block $L5
    block $L4
    block $L3
    block $L2
    block $L1
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 0
    i64.ne
    br_if $L1
    local.get $ut_fn_env
    local.get $ut_fn_arg
    call $ut_fn_eval0
    return
    br $L2
    end ;; L1
    end ;; L2
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 1
    i64.ne
    br_if $L3
    local.get $ut_fn_arg
    call $square
    return
    br $L4
    end ;; L3
    end ;; L4
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 2
    i64.ne
    br_if $L5
    local.get $ut_fn_arg
    call $add_one
    return
    br $L6
    end ;; L5
    end ;; L6
    i64.const 0
    return
  )

  (func $ut_fn_make0 (param $ut_fn_slot0 i64) (param $ut_fn_slot1 i64) (result i64)
    (local $ut_fn_env i64)
    call $ut.map_create
    local.set $ut_fn_env
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    i64.const 0
    call $ut.map_set
    drop
    local.get $ut_fn_env
    i32.const 3
    i32.const 1
    call $ut.text_value
    local.get $ut_fn_slot0
    call $ut.map_set
    drop
    local.get $ut_fn_env
    i32.const 4
    i32.const 1
    call $ut.text_value
    local.get $ut_fn_slot1
    call $ut.map_set
    drop
    local.get $ut_fn_env
    return
  )

  (func $ut_fn_make1 (result i64)
    (local $ut_fn_env i64)
    call $ut.map_create
    local.set $ut_fn_env
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    i64.const 1
    call $ut.map_set
    drop
    local.get $ut_fn_env
    return
  )

  (func $ut_fn_make2 (result i64)
    (local $ut_fn_env i64)
    call $ut.map_create
    local.set $ut_fn_env
    local.get $ut_fn_env
    i32.const 0
    i32.const 3
    call $ut.text_value
    i64.const 2
    call $ut.map_set
    drop
    local.get $ut_fn_env
    return
  )

  (func $ut_fn_eval0 (param $ut_fn_env i64) (param $value i64) (result i64)
    local.get $ut_fn_env
    i32.const 4
    i32.const 1
    call $ut.text_value
    call $ut.map_get
    local.get $ut_fn_env
    i32.const 3
    i32.const 1
    call $ut.text_value
    call $ut.map_get
    local.get $value
    call $ut_fn_apply
    call $ut_fn_apply
    return
  )

  (func $square (param $value i64) (result i64)
    local.get $value
    local.get $value
    i64.mul
    return
  )

  (func $add_one (param $value i64) (result i64)
    local.get $value
    i64.const 1
    i64.add
    return
  )

  (func $compose (param $outer i64) (param $inner i64) (result i64)
    local.get $inner
    local.get $outer
    call $ut_fn_make0
    return
  )

  (func $main (export "main")
    (local $square_after_add i64)
    (local $add_after_square i64)
    call $ut_fn_make1
    call $ut_fn_make2
    call $compose
    local.set $square_after_add
    call $ut_fn_make2
    call $ut_fn_make1
    call $compose
    local.set $add_after_square
    local.get $square_after_add
    i64.const 4
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    local.get $add_after_square
    i64.const 4
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    local.get $square_after_add
    local.get $add_after_square
    call $compose
    i64.const 2
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    return
  )
)
