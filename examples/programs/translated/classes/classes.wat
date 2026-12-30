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
  (data (i32.const 3) ".value")
  (data (i32.const 9) "missing method")

  (func $ut_obj_new436f756e746572 (param $value i64) (result i64)
    (local $ut_obj_self i64)
    call $ut.map_create
    local.set $ut_obj_self
    local.get $ut_obj_self
    i32.const 0
    i32.const 3
    call $ut.text_value
    i64.const 0
    call $ut.map_set
    drop
    local.get $ut_obj_self
    i32.const 3
    i32.const 6
    call $ut.text_value
    local.get $value
    call $ut.map_set
    drop
    local.get $ut_obj_self
    return
  )

  (func $ut_obj_body0v696e637265617365 (param $ut_obj_self i64) (param $amount i64) (result i64)
    local.get $ut_obj_self
    i32.const 3
    i32.const 6
    call $ut.text_value
    local.get $ut_obj_self
    i32.const 3
    i32.const 6
    call $ut.text_value
    call $ut.map_get
    local.get $amount
    i64.add
    call $ut.map_set
    drop
    i64.const 0
    return
  )

  (func $ut_obj_body0r72656164 (param $ut_obj_self i64) (result i64)
    local.get $ut_obj_self
    i32.const 3
    i32.const 6
    call $ut.text_value
    call $ut.map_get
    return
  )

  (func $ut_obj_call696e637265617365 (param $ut_obj_self i64) (param $ut_obj_arg1 i64) (result i64)
    block $L2
    block $L1
    local.get $ut_obj_self
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 0
    i64.ne
    br_if $L1
    local.get $ut_obj_self
    local.get $ut_obj_arg1
    call $ut_obj_body0v696e637265617365
    return
    br $L2
    end ;; L1
    end ;; L2
    local.get $ut_obj_self
    i32.const 9
    i32.const 14
    call $ut.text_value
    call $ut.map_get
    return
  )

  (func $ut_obj_call72656164 (param $ut_obj_self i64) (result i64)
    block $L2
    block $L1
    local.get $ut_obj_self
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 0
    i64.ne
    br_if $L1
    local.get $ut_obj_self
    call $ut_obj_body0r72656164
    return
    br $L2
    end ;; L1
    end ;; L2
    local.get $ut_obj_self
    i32.const 9
    i32.const 14
    call $ut.text_value
    call $ut.map_get
    return
  )

  (func $main (export "main")
    (local $first i64)
    (local $second i64)
    i64.const 3
    call $ut_obj_new436f756e746572
    local.set $first
    i64.const 7
    call $ut_obj_new436f756e746572
    local.set $second
    local.get $first
    i64.const 2
    call $ut_obj_call696e637265617365
    drop
    local.get $first
    call $ut_obj_call72656164
    call $print_integer
    call $print_newline
    local.get $second
    call $ut_obj_call72656164
    call $print_integer
    call $print_newline
    return
  )
)
