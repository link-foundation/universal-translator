  (func $real_remainder (param $dividend f64) (param $divisor f64) (result f64)
    (local $left f64) (local $right f64) (local $scaled f64)
    (local.set $left (f64.abs (local.get $dividend)))
    (local.set $right (f64.abs (local.get $divisor)))
    (if (i32.or
          (i32.or (f64.eq (local.get $left) (f64.const inf)) (f64.eq (local.get $right) (f64.const 0)))
          (i32.or (f64.ne (local.get $left) (local.get $left)) (f64.ne (local.get $right) (local.get $right))))
      (then (return (f64.const nan))))
    (if (f64.lt (local.get $left) (local.get $right))
      (then (return (local.get $dividend))))
    (local.set $scaled (local.get $right))
    (loop $scale
      (if (f64.le (f64.add (local.get $scaled) (local.get $scaled)) (local.get $left))
        (then
          (local.set $scaled (f64.mul (local.get $scaled) (f64.const 2)))
          (br $scale))))
    (loop $reduce
      (if (f64.ge (local.get $scaled) (local.get $right))
        (then
          (if (f64.ge (local.get $left) (local.get $scaled))
            (then (local.set $left (f64.sub (local.get $left) (local.get $scaled)))))
          (local.set $scaled (f64.mul (local.get $scaled) (f64.const 0.5)))
          (br $reduce))))
    (f64.copysign (local.get $left) (local.get $dividend))
  )
