(module
  (import "env" "random_below" (func $ut.random_below (param i64) (result i64)))
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_newline" (func $print_newline))
  (func (export "main")
    (local $chosen i64)
    block $done
      loop $draw
        i64.const 20
        call $ut.random_below
        local.set $chosen
        local.get $chosen
        call $print_integer
        call $print_newline
        local.get $chosen
        i64.const 10
        i64.eq
        br_if $done
        i64.const 20
        call $ut.random_below
        call $print_integer
        call $print_newline
        br $draw
      end
    end
  )
)
