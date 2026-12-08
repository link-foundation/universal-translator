(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_newline" (func $line))
  (memory 1)
  (data (i32.const 0) "\07\00\00\00\fc\ff\ff\ff\07\00\00\00\00\00\00\00")

  (func (export "main")
    (local $address i32)
    loop $next
      local.get $address
      i32.load
      i64.extend_i32_s
      call $number
      call $line
      local.get $address
      i32.const 4
      i32.add
      local.tee $address
      i32.const 16
      i32.lt_u
      br_if $next
    end
  )
)
