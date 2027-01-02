(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_real" (func $print_real (param f64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (memory (export "memory") 256)

  ;; Convert temperatures between Celsius and Fahrenheit
  (func $to_fahrenheit (param $celsius i64) (result i64)
    ;; @types real real
    (local $.real i64)
    i64.const -9223372036854775807
    drop
    i32.const 2
    drop
    i32.const 0
    drop
    i32.const 5
    drop
    i32.const 1
    drop
    i32.const 5
    drop
    local.get $celsius
    f64.const 9
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.mul
    i64.reinterpret_f64
    f64.const 5
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.div
    i64.reinterpret_f64
    f64.const 32
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.add
    i64.reinterpret_f64
    return
  )

  (func $to_celsius (param $fahrenheit i64) (result i64)
    ;; @types real real
    (local $.real i64)
    i64.const -9223372036854775807
    drop
    i32.const 2
    drop
    i32.const 0
    drop
    i32.const 5
    drop
    i32.const 1
    drop
    i32.const 5
    drop
    local.get $fahrenheit
    f64.const 32
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.sub
    i64.reinterpret_f64
    f64.const 5
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.mul
    i64.reinterpret_f64
    f64.const 9
    i64.reinterpret_f64
    local.set $.real
    f64.reinterpret_i64
    local.get $.real
    f64.reinterpret_i64
    f64.div
    i64.reinterpret_f64
    return
  )

  (func $main (export "main")
    f64.const 37.5
    i64.reinterpret_f64
    call $to_fahrenheit
    f64.reinterpret_i64
    call $print_real
    call $print_newline
    f64.const -17.5
    i64.reinterpret_f64
    call $to_fahrenheit
    f64.reinterpret_i64
    call $print_real
    call $print_newline
    f64.const 99.5
    i64.reinterpret_f64
    call $to_celsius
    f64.reinterpret_i64
    call $print_real
    call $print_newline
    f64.const 0.5
    i64.reinterpret_f64
    call $to_celsius
    f64.reinterpret_i64
    call $print_real
    call $print_newline
    return
  )
)
