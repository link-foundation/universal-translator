(module
  (import "env" "print_integer" (func $integer (param i64)))
  (import "env" "print_newline" (func $newline))

  (func $sum_digits (param $value i64) (param $radix i64) (result i64)
    (local $sum i64)
    i64.const 0
    local.set $sum
    local.get $value
    i64.const 0
    i64.gt_s
    if
      loop $digit
        local.get $sum
        local.get $value
        local.get $radix
        i64.rem_s
        i64.add
        local.set $sum
        local.get $value
        local.get $radix
        i64.div_s
        local.set $value
        local.get $value
        i64.const 0
        i64.gt_s
        br_if $digit
      end
    end
    local.get $sum
    return
  )

  (func (export "main")
    i64.const 1
    i64.const 10
    call $sum_digits
    call $integer
    call $newline
    i64.const 1234
    i64.const 10
    call $sum_digits
    call $integer
    call $newline
    i64.const 254
    i64.const 16
    call $sum_digits
    call $integer
    call $newline
    i64.const 3854
    i64.const 16
    call $sum_digits
    call $integer
    call $newline
    i64.const 0
    i64.const 7
    call $sum_digits
    call $integer
    call $newline
    i64.const 2147483647
    i64.const 2
    call $sum_digits
    call $integer
    call $newline
    i64.const 46655
    i64.const 36
    call $sum_digits
    call $integer
    call $newline
  )
)
