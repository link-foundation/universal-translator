(module
  (import "env" "print_text" (func $word (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 16) "evenodd")

  (func $yes
    i32.const 16
    i32.const 4
    call $word
    call $line
  )

  (func $no
    i32.const 20
    i32.const 3
    call $word
    call $line
  )

  (func $classify (param $value i64)
    local.get $value
    i64.const 2
    i64.rem_s
    i64.eqz
    if
      call $yes
    else
      call $no
    end
  )

  (func (export "main")
    i64.const -2147483648
    call $classify
    i64.const -31
    call $classify
    i64.const -30
    call $classify
    i64.const -1
    call $classify
    i64.const 0
    call $classify
    i64.const 1
    call $classify
    i64.const 2
    call $classify
    i64.const 37
    call $classify
    i64.const 46
    call $classify
    i64.const 2147483647
    call $classify
  )
)
