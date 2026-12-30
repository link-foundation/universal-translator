(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "absolute_integer" (func $ut.absolute_integer (param i64) (result i64)))
  (import "env" "text_utf16_length" (func $ut.text_utf16_length (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "a\F0\9F\98\80")
  (global $heap (mut i32) (i32.const 8))

  (func $main (export "main")
    ;; @types _ _ _ text
    (local $signed_value i64)
    (local $items i64)
    (local $text i64)
    (local $.dup i64)
    (local $.value i64)
    ;; Find an absolute value and count the elements of an array and a string.
    i64.const -4
    local.set $signed_value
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
    local.set $items
    i32.const 0
    i32.const 5
    call $ut.text_value
    local.set $text
    local.get $signed_value
    call $ut.absolute_integer
    call $print_integer
    call $print_newline
    local.get $items
    i64.const 8
    i64.sub
    i32.wrap_i64
    i64.load
    call $print_integer
    call $print_newline
    local.get $text
    call $ut.text_utf16_length
    call $print_integer
    call $print_newline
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
