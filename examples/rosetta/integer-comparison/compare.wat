(module
  (import "env" "read_line" (func $ut.read_line (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (import "env" "text_scalar_at" (func $ut.text_scalar_at (param i64 i64) (result i64)))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "text_scalar_compare" (func $ut.text_scalar_compare (param i64 i64) (result i64)))
  (import "env" "print_text" (func $print (param i32 i32)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 0) "0123456789-+")
  (data (i32.const 16) "less")
  (data (i32.const 24) "equal")
  (data (i32.const 32) "greater")

  (func $value (param $line i64) (result i64)
    ;; @types _ text text text _ _ _ _ _ _
    (local $alphabet i64)
    (local $scalar i64)
    (local $length i64)
    (local $index i64)
    (local $sign i64)
    (local $magnitude i64)
    (local $threshold i64)
    (local $rank i64)
    i64.const -9223372036854775808
    drop
    i32.const 1
    drop
    i32.const 1
    drop
    i32.const 0
    i32.const 12
    call $ut.text_value
    local.set $alphabet
    local.get $line
    i64.const 0
    call $ut.text_scalar_at
    local.set $scalar
    local.get $line
    call $ut.text_scalar_length
    local.set $length
    i64.const 1
    local.set $index
    i64.const 0
    local.set $magnitude
    i64.const 1
    local.set $sign
    local.get $scalar
    local.get $alphabet
    i64.const 10
    call $ut.text_scalar_at
    i64.eq
    if
      i64.const -1
      local.set $sign
    else
      local.get $scalar
      local.get $alphabet
      i64.const 11
      call $ut.text_scalar_at
      i64.ne
      if
        i64.const 0
        local.set $index
      end
    end
    local.get $index
    local.get $length
    i64.lt_s
    if
      loop $decimal
        local.get $line
        local.get $index
        call $ut.text_scalar_at
        local.set $scalar
        i64.const 0
        local.set $threshold
        i64.const 0
        local.set $rank
        loop $rank_digit
          local.get $scalar
          local.get $alphabet
          local.get $threshold
          call $ut.text_scalar_at
          call $ut.text_scalar_compare
          i64.const 0
          i64.gt_s
          if
            local.get $rank
            i64.const 1
            i64.add
            local.set $rank
          end
          local.get $threshold
          i64.const 1
          i64.add
          local.set $threshold
          local.get $threshold
          i64.const 9
          i64.lt_s
          br_if $rank_digit
        end
        local.get $magnitude
        i64.const 10
        i64.mul
        local.get $rank
        i64.add
        local.set $magnitude
        local.get $index
        i64.const 1
        i64.add
        local.set $index
        local.get $index
        local.get $length
        i64.lt_s
        br_if $decimal
      end
    end
    local.get $sign
    local.get $magnitude
    i64.mul
    return
  )

  (func (export "main")
    (local $left i64)
    (local $right i64)
    call $ut.read_line
    call $value
    local.set $left
    call $ut.read_line
    call $value
    local.set $right
    local.get $left
    local.get $right
    i64.lt_s
    if
      i32.const 16
      i32.const 4
      call $print
    else
      local.get $left
      local.get $right
      i64.eq
      if
        i32.const 24
        i32.const 5
        call $print
      else
        i32.const 32
        i32.const 7
        call $print
      end
    end
    call $newline
  )
)
