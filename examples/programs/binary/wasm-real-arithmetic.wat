(module
  (import "env" "print_real" (func $print (param f64)))
  (import "env" "print_newline" (func $newline))
  (func $squares (param $one f64) (param $two f64) (result f64)
    (local $total f64)
    local.get $total
    local.get $one
    local.get $one
    f64.mul
    f64.add
    local.tee $total
    local.get $two
    local.get $two
    f64.mul
    f64.add)
  (func (export "main")
    f64.const -2.25
    f64.const 4
    call $squares
    call $print
    call $newline
    f64.const 2.5
    f64.neg
    f64.const 0.125
    f64.sub
    call $print
    call $newline))
