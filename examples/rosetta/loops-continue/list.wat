(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (memory (export "memory") 1)
  (data (i32.const 0) ", ")
  (func (export "main")
    (local $number i64)
    i64.const 0
    local.set $number
    block $done
      loop $iterate
        local.get $number
        i64.const 1
        i64.add
        local.set $number
        local.get $number
        i64.const 10
        i64.gt_s
        br_if $done
        local.get $number
        i64.const 5
        i64.rem_s
        i64.eqz
        if
          local.get $number
          call $print_integer
          call $print_newline
          br $iterate
        end
        local.get $number
        call $print_integer
        i32.const 0
        i32.const 2
        call $print_text
        br $iterate
      end
    end
  )
)
