(module
  (import "env" "print_real" (func $print_real (param f64)))
  (import "env" "print_newline" (func $print_newline))
  (memory (export "memory") 1)
  (global $next_free (mut i32) (i32.const 0))

  (func $square_slice (param $vector i64) (param $begin i64) (param $end i64) (result i64)
    ;; @types real array<real> _ _ real real
    (local $sum i64)
    (local $coordinate i64)
    (local $.real i64)
    f64.const 0
    i64.reinterpret_f64
    local.set $sum
    local.get $begin
    local.get $end
    i64.lt_s
    if
      loop $square
        local.get $vector
        local.get $begin
        i64.const 3
        i64.shl
        i64.add
        i32.wrap_i64
        f64.load
        i64.reinterpret_f64
        local.set $coordinate
        local.get $sum
        local.get $coordinate
        local.get $coordinate
        local.set $.real
        f64.reinterpret_i64
        local.get $.real
        f64.reinterpret_i64
        f64.mul
        i64.reinterpret_f64
        local.set $.real
        f64.reinterpret_i64
        local.get $.real
        f64.reinterpret_i64
        f64.add
        i64.reinterpret_f64
        local.set $sum
        local.get $begin
        i64.const 1
        i64.add
        local.set $begin
        local.get $begin
        local.get $end
        i64.lt_s
        br_if $square
      end
    end
    local.get $sum
    return
  )

  (func $set_coordinate (param $vector i64) (param $index i64) (param $coordinate i64)
    ;; @types _ array<real> _ real
    (local $.value i64)
    local.get $vector
    local.get $index
    i64.const 3
    i64.shl
    local.get $coordinate
    local.set $.value
    i64.add
    i32.wrap_i64
    local.get $.value
    f64.reinterpret_i64
    f64.store
  )

  (func $report (param $vector i64) (param $begin i64) (param $end i64)
    ;; @types _ array<real> _ _
    local.get $vector
    local.get $begin
    local.get $end
    call $square_slice
    f64.reinterpret_i64
    call $print_real
    call $print_newline
  )

  (func (export "main")
    ;; @types _ array<real>
    (local $coordinates i64)
    i64.const 13
    f64.const 0
    i64.reinterpret_f64
    call $new_array
    local.set $coordinates
    local.get $coordinates
    i64.const 0
    f64.const -2.5
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 1
    f64.const -3
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 2
    f64.const 4
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 3
    f64.const -12
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 4
    f64.const 1.5
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 5
    f64.const -2.25
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 6
    f64.const 4
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 7
    f64.const -0.5
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 9
    f64.const 3
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 10
    f64.const 2.75
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 11
    f64.const -1
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 12
    f64.const 0.125
    i64.reinterpret_f64
    call $set_coordinate
    local.get $coordinates
    i64.const 0
    i64.const 0
    call $report
    local.get $coordinates
    i64.const 0
    i64.const 1
    call $report
    local.get $coordinates
    i64.const 1
    i64.const 4
    call $report
    local.get $coordinates
    i64.const 4
    i64.const 7
    call $report
    local.get $coordinates
    i64.const 7
    i64.const 13
    call $report
  )

  (func $new_array (param $length i64) (param $fill i64) (result i64)
    (local $block i32)
    (local $index i32)
    global.get $next_free
    local.tee $block
    local.get $length
    i64.store
    local.get $block
    i32.const 8
    i32.add
    local.tee $block
    local.get $length
    i32.wrap_i64
    i32.const 3
    i32.shl
    i32.add
    global.set $next_free
    local.get $length
    i64.const 0
    i64.gt_s
    if
      loop $initialize
        local.get $block
        local.get $index
        i32.const 3
        i32.shl
        i32.add
        local.get $fill
        i64.store
        local.get $index
        i32.const 1
        i32.add
        local.tee $index
        i64.extend_i32_u
        local.get $length
        i64.lt_u
        br_if $initialize
      end
    end
    local.get $block
    i64.extend_i32_u
  )
)
