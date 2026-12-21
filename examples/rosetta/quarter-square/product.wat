(module
  (import "env" "random_below" (func $draw (param i64) (result i64)))
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_text" (func $text (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 2044) " ")
  (func (export "main")
    (local $index i32)
    (local $increment i32)
    (local $sum i32)
    (local $remaining i32)
    (local $x i32)
    (local $y i32)
    (local $gap i32)
    (local $answer i32)
    i32.const 1
    local.set $index
    block $built
      loop $build
        local.get $index
        i32.const 511
        i32.ge_s
        br_if $built
        local.get $index
        i32.const 2
        i32.rem_s
        i32.eqz
        if
          local.get $increment
          i32.const 1
          i32.add
          local.set $increment
        end
        local.get $sum
        local.get $increment
        i32.add
        local.set $sum
        local.get $index
        i32.const 4
        i32.mul
        local.get $sum
        i32.store
        local.get $index
        i32.const 1
        i32.add
        local.set $index
        br $build
      end
    end
    i32.const 10
    local.set $remaining
    block $done
      loop $sample
        local.get $remaining
        i32.eqz
        br_if $done
        i64.const 256
        call $draw
        i32.wrap_i64
        local.set $x
        i64.const 256
        call $draw
        i32.wrap_i64
        local.set $y
        local.get $y
        local.get $x
        i32.sub
        local.set $gap
        local.get $gap
        i32.const 0
        i32.lt_s
        if
          local.get $x
          local.get $y
          i32.sub
          local.set $gap
        end
        local.get $x
        local.get $y
        i32.add
        i32.const 4
        i32.mul
        i32.load
        local.get $gap
        i32.const 4
        i32.mul
        i32.load
        i32.sub
        local.set $answer
        local.get $x
        i64.extend_i32_s
        call $number
        i32.const 2044
        i32.const 1
        call $text
        local.get $y
        i64.extend_i32_s
        call $number
        i32.const 2044
        i32.const 1
        call $text
        local.get $answer
        i64.extend_i32_s
        call $number
        i32.const 2044
        i32.const 1
        call $text
        local.get $x
        local.get $y
        i32.mul
        i64.extend_i32_s
        call $number
        call $line
        local.get $remaining
        i32.const 1
        i32.sub
        local.set $remaining
        br $sample
      end
    end
  )
)
