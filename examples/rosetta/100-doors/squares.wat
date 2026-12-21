(module
  (import "env" "print_integer" (func $integer (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $root i64)
    i64.const 1
    local.set $root
    loop $squares
      local.get $root
      local.get $root
      i64.mul
      call $integer
      call $newline
      local.get $root
      i64.const 1
      i64.add
      local.set $root
      local.get $root
      i64.const 10
      i64.le_s
      br_if $squares
    end
  )
)
