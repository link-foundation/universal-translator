(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_newline" (func $line))

  (func $factorial (param $remaining i64) (result i64)
    (local $product i64)
    i64.const 1
    local.set $product
    local.get $remaining
    i64.const 1
    i64.gt_s
    if
      loop $multiply
        local.get $product
        local.get $remaining
        i64.mul
        local.set $product
        local.get $remaining
        i64.const 1
        i64.sub
        local.set $remaining
        local.get $remaining
        i64.const 1
        i64.gt_s
        br_if $multiply
      end
    end
    local.get $product
    return
  )

  (func (export "main")
    i64.const 0
    call $factorial
    call $number
    call $line
    i64.const 1
    call $factorial
    call $number
    call $line
    i64.const 5
    call $factorial
    call $number
    call $line
    i64.const 10
    call $factorial
    call $number
    call $line
  )
)
