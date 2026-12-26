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

  (func $ut_fn_apply (param $ut_fn_env i64) (param $ut_fn_arg i64) (result i64)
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
    call $double
    return
    br $L4
    end ;; L3
    end ;; L4
    i64.const 0
    return
  )

  (func $ut_fn_make0 (result i64)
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

  (func $ut_fn_eval0 (param $ut_fn_env i64) (param $value i64) (result i64)
    local.get $value
    i64.const 3
    i64.add
    return
  )

  (func $double (param $value i64) (result i64)
    local.get $value
    i64.const 2
    i64.mul
    return
  )

  (func $apply_twice (param $callback i64) (param $value i64) (result i64)
    local.get $callback
    local.get $callback
    local.get $value
    call $ut_fn_apply
    call $ut_fn_apply
    return
  )

  (func $main (export "main")
    (local $operation i64)
    call $ut_fn_make1
    local.set $operation
    local.get $operation
    i64.const 7
    call $apply_twice
    call $print_integer
    call $print_newline
    call $ut_fn_make0
    i64.const 7
    call $apply_twice
    call $print_integer
    call $print_newline
    return
  )
)
