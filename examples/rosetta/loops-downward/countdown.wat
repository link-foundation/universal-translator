(module
  (import "env" "print_integer" (func $integer (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $term i64)
    i64.const 10
    local.set $term
    block $end
      loop $next
        local.get $term
        i64.const 0
        i64.lt_s
        br_if $end
        local.get $term
        call $integer
        call $newline
        local.get $term
        i64.const 1
        i64.sub
        local.set $term
        br $next
      end
    end
  )
)
