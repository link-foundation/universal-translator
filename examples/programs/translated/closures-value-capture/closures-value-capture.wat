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

  (func $ut_fn_eval0 (param $ut_fn_env i64) (param $value i64) (result i64)
    local.get $value
    local.get $ut_fn_env
    i32.const 3
    i32.const 1
    call $ut.text_value
    call $ut.map_get
    local.get $ut_fn_env
    i32.const 4
    i32.const 1
    call $ut.text_value
    call $ut.map_get
    i64.mul
    i64.add
    return
  )

  (func $make_adder (param $offset i64) (result i64)
    (local $scale i64)
    (local $add i64)
    i64.const 2
    local.set $scale
    local.get $offset
    local.get $scale
    call $ut_fn_make0
    local.set $add
    local.get $add
    return
  )

  (func $main (export "main")
    (local $add_six i64)
    (local $add_ten i64)
    i64.const 3
    call $make_adder
    local.set $add_six
    i64.const 5
    call $make_adder
    local.set $add_ten
    local.get $add_six
    i64.const 10
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    local.get $add_ten
    i64.const 10
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    local.get $add_six
    i64.const 20
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    return
  )
)
