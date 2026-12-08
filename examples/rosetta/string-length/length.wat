(module
  (import "env" "print_integer" (func $number (param i32)))
  (import "env" "print_newline" (func $line))
  (memory 1)
  (data (i32.const 0) "møøse")
  (data (i32.const 16) "𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
  (data (i32.const 48) "J̲o̲s̲é̲")

  (func $show_lengths (param $start i32) (param $bytes i32)
    (local $index i32) (local $points i32)
    ;; In valid UTF-8 each code point starts at exactly one non-continuation byte.
    local.get $bytes
    i32.const 0
    i32.gt_u
    if
      loop $scan
        local.get $points
        local.get $start
        local.get $index
        i32.add
        i32.load8_u
        i32.const 192
        i32.and
        i32.const 128
        i32.ne
        i32.add
        local.set $points

        local.get $index
        i32.const 1
        i32.add
        local.tee $index
        local.get $bytes
        i32.lt_u
        br_if $scan
      end
    end
    local.get $points
    call $number
    call $line
    local.get $bytes
    call $number
    call $line
  )

  (func (export "main")
    i32.const 0
    i32.const 7
    call $show_lengths
    i32.const 16
    i32.const 28
    call $show_lengths
    i32.const 48
    i32.const 14
    call $show_lengths
    i32.const 64
    i32.const 0
    call $show_lengths
  )
)
