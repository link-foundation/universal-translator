(module
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (import "env" "text_utf8_length" (func $ut.text_utf8_length (param i64) (result i64)))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "print_integer" (func $write (param i64)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 0) "J̲o̲s̲é̲")
  (data (i32.const 32) "møøse")
  (data (i32.const 64) "𝔘𝔫𝔦𝔠𝔬𝔡𝔢")

  (func $report (param $sample i64)
    (local $octets i64)
    local.get $sample
    call $ut.text_utf8_length
    local.set $octets
    local.get $sample
    call $ut.text_scalar_length
    call $write
    call $newline
    local.get $octets
    call $write
    call $newline
    return
  )

  (func (export "main")
    i32.const 32
    i32.const 7
    call $ut.text_value
    call $report
    i32.const 64
    i32.const 28
    call $ut.text_value
    call $report
    i32.const 0
    i32.const 14
    call $ut.text_value
    call $report
    i32.const 0
    i32.const 0
    call $ut.text_value
    call $report
    return
  )
)
