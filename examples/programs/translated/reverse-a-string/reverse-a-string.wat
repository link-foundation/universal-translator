;; Reverse the scalar values in a text

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "join_text" (func $ut.join_text (param i64 i64) (result i64)))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "text_scalar_characters" (func $ut.text_scalar_characters (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "a\F0\9F\98\80e\CC\81")
  (data (i32.const 8) "")
  (global $heap (mut i32) (i32.const 8))
  (export "array_heap" (global $heap))
  (export "allocate_array" (func $new_array))

  (func $main (export "main")
    ;; @types _ text text array<text> _ text
    (local $input i64)
    (local $reversed i64)
    (local $characters i64)
    (local $index i64)
    (local $scalar i64)
    (local $.pc i32)
    loop $dispatch
    block $L2
    block $L1
    block $start
    local.get $.pc
    br_table $start $L1 $L2 $start
    end ;; start
    i32.const 0
    i32.const 8
    call $ut.text_value
    local.set $input
    i32.const 8
    i32.const 0
    call $ut.text_value
    local.set $reversed
    local.get $input
    call $ut.text_scalar_characters
    local.set $characters
    i64.const 0
    local.set $index
    end ;; L1
    local.get $index
    local.get $characters
    i64.const 8
    i64.sub
    i32.wrap_i64
    i64.load
    i64.ge_s
    br_if $L2
    local.get $characters
    local.get $index
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    i64.load
    local.set $scalar
    local.get $scalar
    local.get $reversed
    call $ut.join_text
    local.set $reversed
    local.get $index
    i64.const 1
    i64.add
    local.set $index
    i32.const 1
    local.set $.pc
    br $dispatch
    end ;; L2
    local.get $reversed
    call $ut.print_text_value
    call $print_newline
    return
    end ;; dispatch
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
