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
  (data (i32.const 3) ".side")
  (data (i32.const 8) ".width")
  (data (i32.const 14) ".height")
  (data (i32.const 21) "missing method")

  (func $ut_obj_new537175617265 (param $side i64) (result i64)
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
    i32.const 5
    call $ut.text_value
    local.get $side
    call $ut.map_set
    drop
    local.get $ut_obj_self
    return
  )

  (func $ut_obj_body0r61726561 (param $ut_obj_self i64) (result i64)
    local.get $ut_obj_self
    i32.const 3
    i32.const 5
    call $ut.text_value
    call $ut.map_get
    local.get $ut_obj_self
    i32.const 3
    i32.const 5
    call $ut.text_value
    call $ut.map_get
    i64.mul
    return
  )

  (func $ut_obj_new52656374616e676c65 (param $width i64) (param $height i64) (result i64)
    (local $ut_obj_self i64)
    call $ut.map_create
    local.set $ut_obj_self
    local.get $ut_obj_self
    i32.const 0
    i32.const 3
    call $ut.text_value
    i64.const 1
    call $ut.map_set
    drop
    local.get $ut_obj_self
    i32.const 8
    i32.const 6
    call $ut.text_value
    local.get $width
    call $ut.map_set
    drop
    local.get $ut_obj_self
    i32.const 14
    i32.const 7
    call $ut.text_value
    local.get $height
    call $ut.map_set
    drop
    local.get $ut_obj_self
    return
  )

  (func $ut_obj_body1r61726561 (param $ut_obj_self i64) (result i64)
    local.get $ut_obj_self
    i32.const 8
    i32.const 6
    call $ut.text_value
    call $ut.map_get
    local.get $ut_obj_self
    i32.const 14
    i32.const 7
    call $ut.text_value
    call $ut.map_get
    i64.mul
    return
  )

  (func $ut_obj_call61726561 (param $ut_obj_self i64) (result i64)
    block $L4
    block $L3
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
    call $ut_obj_body0r61726561
    return
    br $L2
    end ;; L1
    end ;; L2
    local.get $ut_obj_self
    i32.const 0
    i32.const 3
    call $ut.text_value
    call $ut.map_get
    i64.const 1
    i64.ne
    br_if $L3
    local.get $ut_obj_self
    call $ut_obj_body1r61726561
    return
    br $L4
    end ;; L3
    end ;; L4
    local.get $ut_obj_self
    i32.const 21
    i32.const 14
    call $ut.text_value
    call $ut.map_get
    return
  )

  (func $show_area (param $shape i64)
    local.get $shape
    call $ut_obj_call61726561
    call $print_integer
    call $print_newline
    return
  )

  (func $main (export "main")
    i64.const 4
    call $ut_obj_new537175617265
    call $show_area
    i64.const 4
    i64.const 5
    call $ut_obj_new52656374616e676c65
    call $show_area
    return
  )
)
