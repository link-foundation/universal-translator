(module
  (import "env" "print_real" (func $print (param f64)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (func $norm (param $start i32) (param $remaining i32) (result f64)
    (local $sum f64)
    (local $point f64)
    local.get $remaining
    if
      loop $each
        local.get $start
        f64.load offset=1 align=1
        local.set $point
        local.get $sum
        local.get $point
        local.get $point
        f64.mul
        f64.add
        local.set $sum
        local.get $start
        i32.const 8
        i32.add
        local.set $start
        local.get $remaining
        i32.const 1
        i32.sub
        local.tee $remaining
        br_if $each
      end
    end
    local.get $sum)
  (func $report (param $start i32) (param $length i32)
    local.get $start
    local.get $length
    call $norm
    call $print
    call $newline)
  (func (export "main")
    (call $report (i32.const 0) (i32.const 0))
    (call $report (i32.const 0) (i32.const 1))
    (call $report (i32.const 8) (i32.const 3))
    (call $report (i32.const 32) (i32.const 3))
    ;; Write the high word of 0.125 through the same linear memory.
    (i32.store align=1 (i32.const 101) (i32.const 0x3fc00000))
    (call $report (i32.const 56) (i32.const 6)))
  (data (i32.const 1)
    "\00\00\00\00\00\00\04\c0" ;; -2.5
    "\00\00\00\00\00\00\08\c0" ;; -3
    "\00\00\00\00\00\00\10\40" ;; 4
    "\00\00\00\00\00\00\28\c0" ;; -12
    "\00\00\00\00\00\00\f8\3f" ;; 1.5
    "\00\00\00\00\00\00\02\c0" ;; -2.25
    "\00\00\00\00\00\00\10\40" ;; 4
    "\00\00\00\00\00\00\e0\bf" ;; -0.5
    "\00\00\00\00\00\00\00\00" ;; 0
    "\00\00\00\00\00\00\08\40" ;; 3
    "\00\00\00\00\00\00\06\40" ;; 2.75
    "\00\00\00\00\00\00\f0\bf")) ;; -1
