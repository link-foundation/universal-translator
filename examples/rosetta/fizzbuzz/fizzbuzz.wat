(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_text" (func $word (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 16) "FizzBuzz")

  (func (export "main")
    (local $value i64)
    i64.const 1
    local.set $value
    loop $next
      local.get $value
      i64.const 3
      i64.rem_s
      i64.eqz
      if
        local.get $value
        i64.const 5
        i64.rem_s
        i64.eqz
        if
          i32.const 16
          i32.const 8
          call $word
        else
          i32.const 16
          i32.const 4
          call $word
        end
      else
        local.get $value
        i64.const 5
        i64.rem_s
        i64.eqz
        if
          i32.const 20
          i32.const 4
          call $word
        else
          local.get $value
          call $number
        end
      end
      call $line
      local.get $value
      i64.const 1
      i64.add
      local.set $value
      local.get $value
      i64.const 101
      i64.lt_s
      br_if $next
    end
  )
)
