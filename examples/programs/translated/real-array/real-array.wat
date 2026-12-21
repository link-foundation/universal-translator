(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_real" (func $print_real (param f64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (memory (export "memory") 256)
  (global $heap (mut i32) (i32.const 0))

  (func $main (export "main")
    ;; @types _ array<real>
    (local $measurements i64)
    (local $.dup i64)
    (local $.value i64)
    (local $.real i64)
    ;; Real array values retain their fractional part when stored and read.
    i64.const 2
    f64.const 0
    i64.reinterpret_f64
    call $new_array
    local.tee $.dup
    local.get $.dup
    i64.const 0
    i64.const 3
    i64.shl
    f64.const 1
    i64.reinterpret_f64
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    f64.reinterpret_i64
    f64.store
    local.tee $.dup
    local.get $.dup
    i64.const 1
    i64.const 3
    i64.shl
    f64.const 2.5
    i64.reinterpret_f64
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    f64.reinterpret_i64
    f64.store
    local.set $measurements
    local.get $measurements
    i64.const 0
    i64.const 3
    i64.shl
    local.get $measurements
    i64.const 0
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    f64.load
    i64.reinterpret_f64
    f64.const 2.75
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.add
    i64.reinterpret_f64
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    f64.reinterpret_i64
    f64.store
    local.get $measurements
    i64.const 1
    i64.const 3
    i64.shl
    local.get $measurements
    i64.const 1
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    f64.load
    i64.reinterpret_f64
    f64.const 43
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.sub
    i64.reinterpret_f64
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    f64.reinterpret_i64
    f64.store
    local.get $measurements
    i64.const 8
    i64.sub
    i32.wrap_i64
    i64.load
    call $print_integer
    call $print_newline
    local.get $measurements
    i64.const 0
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    f64.load
    i64.reinterpret_f64
    f64.reinterpret_i64
    call $print_real
    call $print_newline
    local.get $measurements
    i64.const 1
    i64.const 3
    i64.shl
    i64.add
    i32.wrap_i64
    f64.load
    i64.reinterpret_f64
    f64.reinterpret_i64
    call $print_real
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
