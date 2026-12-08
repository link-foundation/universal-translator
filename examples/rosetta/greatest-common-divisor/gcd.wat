(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_newline" (func $newline))

  (func $gcd (param $a i64) (param $b i64) (result i64)
    (local $remainder i64)
    local.get $a
    i64.const 0
    i64.lt_s
    if
      i64.const 0
      local.get $a
      i64.sub
      local.set $a
    end
    local.get $b
    i64.const 0
    i64.lt_s
    if
      i64.const 0
      local.get $b
      i64.sub
      local.set $b
    end

    local.get $b
    i64.const 0
    i64.ne
    if
      loop $divide
        local.get $a
        local.get $b
        i64.rem_s
        local.set $remainder
        local.get $b
        local.set $a
        local.get $remainder
        local.set $b
        local.get $b
        i64.const 0
        i64.ne
        br_if $divide
      end
    end
    local.get $a
  )

  (func $show (param $a i64) (param $b i64)
    local.get $a
    local.get $b
    call $gcd
    call $number
    call $newline
  )

  (func (export "main")
    i64.const 1071
    i64.const 462
    call $show
    i64.const 462
    i64.const 1071
    call $show
    i64.const -81
    i64.const -57
    call $show
    i64.const 27
    i64.const -18
    call $show
    i64.const 0
    i64.const -42
    call $show
    i64.const -42
    i64.const 0
    call $show
    i64.const 0
    i64.const 0
    call $show
    i64.const 46368
    i64.const 28657
    call $show
    i64.const 40902
    i64.const 24140
    call $show
  )
)
