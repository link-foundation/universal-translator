(module
  (import "env" "print_integer" (func $print (param i32)))
  (import "env" "print_newline" (func $newline))
  (func $show (param $value i32)
    local.get $value
    call $print
    call $newline
  )
  (func $rem (param $dividend i32) (param $divisor i32) (result i32)
    local.get $dividend
    local.get $divisor
    i32.rem_s
  )
  (func (export "main")
    (local $negative i64)
    (local $positive i64)
    i64.const -4294967296
    local.set $negative
    i64.const 4294967296
    local.set $positive

    (call $show (i64.eqz (i64.const 0)))
    (call $show (i64.eq (local.get $negative) (local.get $negative)))
    (call $show (i64.ne (local.get $negative) (local.get $positive)))
    (call $show (i64.lt_s (local.get $negative) (local.get $positive)))
    (call $show (i64.lt_u (local.get $negative) (local.get $positive)))
    (call $show (i64.gt_s (local.get $negative) (local.get $positive)))
    (call $show (i64.gt_u (local.get $negative) (local.get $positive)))
    (call $show (i64.le_s (local.get $positive) (local.get $negative)))
    (call $show (i64.le_u (local.get $positive) (local.get $negative)))
    (call $show (i64.ge_s (local.get $positive) (local.get $negative)))
    (call $show (i64.ge_u (local.get $positive) (local.get $negative)))
    (call $show (i64.lt_u (local.get $negative) (i64.const -1)))

    (if (i64.eqz (i64.const 0))
      (then (call $show (i32.const 42)))
    )
    (if (i64.eqz (local.get $positive))
      (then (call $show (i32.const 99)))
    )
    (call $show (call $rem (i32.const -7) (i32.const 3)))
    (call $show (call $rem (i32.const 7) (i32.const -3)))
    (call $show (call $rem (i32.const -6) (i32.const 3)))
    (call $show (call $rem (i32.const -2147483648) (i32.const -1)))
  )
)
