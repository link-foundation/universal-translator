(module
  (import "env" "print_integer" (func $print (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $counter i64)
    i64.const 0
    local.set $counter
    loop $next
      local.get $counter
      i64.const 1
      i64.add
      local.set $counter
      local.get $counter
      call $print
      call $newline
      local.get $counter
      i64.const 6
      i64.rem_s
      i64.const 0
      i64.ne
      br_if $next
    end
  )
)
