(module
  (import "env" "print_integer" (func $integer (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $term i64)
    (local $triangle i64)
    i64.const 0
    local.set $term
    i64.const 0
    local.set $triangle
    block $end
      loop $next
        local.get $term
        i64.const 50
        i64.ge_s
        br_if $end
        local.get $triangle
        local.get $term
        i64.add
        local.set $triangle
        local.get $triangle
        local.get $triangle
        i64.mul
        call $integer
        call $newline
        local.get $term
        i64.const 1
        i64.add
        local.set $term
        br $next
      end
    end
  )
)
