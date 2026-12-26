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
  (global $heap (mut i32) (i32.const 8))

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

  (func $ut_fn_eval0 (param $ut_fn_env i64) (param $value i64) (result i64)
    local.get $value
    i64.const 3
    i64.mul
    return
  )

  (func $apply_to_each (param $callback i64)
    (local $values i64)
    (local $index i64)
    (local $value i64)
    (local $.pc i32)
    (local $.dup i64)
    (local $.value i64)
    loop $dispatch
    block $L2
    block $L1
    block $start
    local.get $.pc
    br_table $start $L1 $L2 $start
    end ;; start
    i64.const 3
    i64.const 0
    call $new_array
    local.tee $.dup
    local.get $.dup
    i64.const 0
    i64.const 3
    i64.shl
    i64.const 1
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    i64.store
    local.tee $.dup
    local.get $.dup
    i64.const 1
    i64.const 3
    i64.shl
    i64.const 2
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    i64.store
    local.tee $.dup
    local.get $.dup
    i64.const 2
    i64.const 3
    i64.shl
    i64.const 3
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    i64.store
    local.set $values
    i64.const 0
    local.set $index
    end ;; L1
    local.get $index
    local.get $values
    i64.const 8
    i64.sub
    i32.wrap_i64
    i64.load
    i64.ge_s
    br_if $L2
    local.get $values
    local.get $index
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    i64.load
    local.set $value
    local.get $callback
    local.get $value
    call $ut_fn_apply
    call $print_integer
    call $print_newline
    local.get $index
    i64.const 1
    i64.add
    local.set $index
    i32.const 1
    local.set $.pc
    br $dispatch
    end ;; L2
    return
    end ;; dispatch
  )

  (func $main (export "main")
    call $ut_fn_make0
    call $apply_to_each
    return
  )

  (func $new_array (param $length i64) (param $fill i64) (result i64)
    (local $block i32)
    (local $index i64)
    (local $end i32)
    (local $pages i32)
    global.get $heap
    local.set $block
    local.get $length
    i32.const -1
    local.get $block
    i32.sub
    i32.const 3
    i32.shr_u
    i64.extend_i32_u
    i64.ge_u
    if
      unreachable
    end
    local.get $block
    local.get $length
    i32.wrap_i64
    i32.const 3
    i32.shl
    i32.const 8
    i32.add
    i32.add
    local.tee $end
    i32.const 1
    i32.sub
    i32.const 16
    i32.shr_u
    i32.const 1
    i32.add
    local.tee $pages
    memory.size
    i32.gt_u
    if
      local.get $pages
      memory.size
      i32.sub
      memory.grow
      i32.const -1
      i32.eq
      if
        unreachable
      end
    end
    local.get $end
    global.set $heap
    local.get $block
    local.get $length
    i64.store
    loop $fill
      local.get $index
      local.get $length
      i64.lt_s
      if
        local.get $block
        local.get $index
        i32.wrap_i64
        i32.const 3
        i32.shl
        i32.add
        local.get $fill
        i64.store offset=8
        local.get $index
        i64.const 1
        i64.add
        local.set $index
        br $fill
      end
    end
    local.get $block
    i32.const 8
    i32.add
    i64.extend_i32_u
  )
)
