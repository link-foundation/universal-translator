(module
  (import "env" "print_text" (func $word (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 16) "leapcommon")

  (func $yes
    i32.const 16
    i32.const 4
    call $word
    call $line
  )

  (func $no
    i32.const 20
    i32.const 6
    call $word
    call $line
  )

  (func $classify (param $value i64)
    local.get $value
    i64.const 4
    i64.rem_s
    i64.eqz
    if
      local.get $value
      i64.const 100
      i64.rem_s
      i64.eqz
      if
        local.get $value
        i64.const 400
        i64.rem_s
        i64.eqz
        if
          call $yes
        else
          call $no
        end
      else
        call $yes
      end
    else
      call $no
    end
  )

  (func (export "main")
    i64.const 1582
    call $classify
    i64.const 1600
    call $classify
    i64.const 1700
    call $classify
    i64.const 1900
    call $classify
    i64.const 1996
    call $classify
    i64.const 1999
    call $classify
    i64.const 2000
    call $classify
    i64.const 2004
    call $classify
    i64.const 2024
    call $classify
    i64.const 2100
    call $classify
    i64.const 2400
    call $classify
  )
)
