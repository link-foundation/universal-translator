(module
  (import "env" "read_line" (func $ut.read_line (result i64)))
  (import "env" "text_scalar_at" (func $ut.text_scalar_at (param i64 i64) (result i64)))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "print_text" (func $print (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 0) "yes")
  (data (i32.const 8) "no")

  (func $mismatches (param $text i64) (result i64)
    ;; @types _ text _ _ _
    (local $front i64)
    (local $back i64)
    (local $count i64)
    i64.const -9223372036854775808
    drop
    i32.const 1
    drop
    i32.const 1
    drop
    i64.const 0
    local.set $front
    i64.const 0
    local.set $count
    local.get $text
    call $ut.text_scalar_length
    i64.const 1
    i64.sub
    local.set $back
    local.get $front
    local.get $back
    i64.lt_s
    if
      loop $pairs
        local.get $text
        local.get $front
        call $ut.text_scalar_at
        local.get $text
        local.get $back
        call $ut.text_scalar_at
        i64.ne
        if
          local.get $count
          i64.const 1
          i64.add
          local.set $count
        end
        local.get $front
        i64.const 1
        i64.add
        local.set $front
        local.get $back
        i64.const 1
        i64.sub
        local.set $back
        local.get $front
        local.get $back
        i64.lt_s
        br_if $pairs
      end
    end
    local.get $count
    return
  )

  (func (export "main")
    call $ut.read_line
    call $mismatches
    i64.eqz
    if
      i32.const 0
      i32.const 3
      call $print
    else
      i32.const 8
      i32.const 2
      call $print
    end
    call $line
  )
)
