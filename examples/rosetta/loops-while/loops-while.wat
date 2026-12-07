(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_newline" (func $line))

  (func (export "main")
    (local $value i64)
    i64.const 1024
    local.set $value
    loop $halve
      local.get $value
      call $number
      call $line
      local.get $value
      i64.const 2
      i64.div_s
      local.set $value
      local.get $value
      i64.const 0
      i64.gt_s
      br_if $halve
    end
  )
)
