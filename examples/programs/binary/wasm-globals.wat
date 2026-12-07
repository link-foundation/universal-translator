(module
  (import "env" "print_integer" (func $print32 (param i32)))
  (import "env" "print_integer" (func $print64 (param i64)))
  (import "env" "print_newline" (func $newline))
  (global $narrow (mut i32) (i32.const 1))
  (global $step i32 (i32.const 5))
  (global $wide (mut i64) (i64.const 1099511627776))
  (func $update (param i32 i64) (local i32)
    global.get $narrow
    local.get 0
    i32.add
    local.tee 2
    global.set $narrow
    local.get 2
    drop
    local.get 1
    global.set $wide)
  (func $bump (result i32)
    global.get $step
    global.get $wide
    call $update
    global.get $narrow)
  (func (export "main") (local i64)
    global.get $wide
    local.set 0
    global.get $narrow
    global.get $step
    i64.const -19
    call $update
    call $print32
    call $newline
    global.get $narrow
    call $print32
    call $newline
    global.get $wide
    call $print64
    call $newline
    call $bump
    call $print32
    call $newline
    global.get $narrow
    call $print32
    call $newline
    local.get 0
    call $print64
    call $newline))
