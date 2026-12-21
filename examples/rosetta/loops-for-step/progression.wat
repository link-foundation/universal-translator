(module
  (import "env" "print_integer" (func $integer (param i64)))
  (import "env" "print_newline" (func $newline))

  (func $print_terms (param $term i64) (param $last i64) (param $stride i64)
    local.get $term
    local.get $last
    i64.le_s
    if
      loop $next
        local.get $term
        call $integer
        call $newline
        local.get $term
        local.get $stride
        i64.add
        local.set $term
        local.get $term
        local.get $last
        i64.le_s
        br_if $next
      end
    end
  )

  (func (export "main")
    i64.const -4
    i64.const 7
    i64.const 3
    call $print_terms
    i64.const 0
    i64.const 10
    i64.const 5
    call $print_terms
  )
)
