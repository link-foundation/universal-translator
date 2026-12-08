(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_newline" (func $line))

  (func $fibonacci (param $index i64) (result i64)
    (local $previous i64)
    (local $current i64)
    (local $next i64)
    i64.const 0
    local.set $previous
    i64.const 1
    local.set $current
    local.get $index
    i64.const 0
    i64.gt_s
    if
      loop $advance
        local.get $previous
        local.get $current
        i64.add
        local.set $next
        local.get $current
        local.set $previous
        local.get $next
        local.set $current
        local.get $index
        i64.const 1
        i64.sub
        local.set $index
        local.get $index
        i64.const 0
        i64.gt_s
        br_if $advance
      end
    end
    local.get $previous
    return
  )

  (func (export "main")
    i64.const 0
    call $fibonacci
    call $number
    call $line
    i64.const 1
    call $fibonacci
    call $number
    call $line
    i64.const 2
    call $fibonacci
    call $number
    call $line
    i64.const 7
    call $fibonacci
    call $number
    call $line
    i64.const 12
    call $fibonacci
    call $number
    call $line
    i64.const 20
    call $fibonacci
    call $number
    call $line
    i64.const 40
    call $fibonacci
    call $number
    call $line
  )
)
