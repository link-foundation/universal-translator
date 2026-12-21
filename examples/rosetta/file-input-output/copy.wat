(module
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (import "env" "read_file_bytes_into_array" (func $ut.read_file_bytes (param i64) (result i64)))
  (import "env" "write_file_bytes_from_array" (func $ut.write_file_bytes (param i64 i64) (result i64)))
  (memory (export "memory") 1)
  (data (i32.const 8) "input.txt")
  (data (i32.const 24) "output.txt")
  (global $heap (mut i32) (i32.const 40))
  (export "array_heap" (global $heap))
  (export "allocate_array" (func $new_array))

  (func (export "main")
    (local $contents i64)
    i32.const 8
    i32.const 9
    call $ut.text_value
    call $ut.read_file_bytes
    local.set $contents
    i32.const 24
    i32.const 10
    call $ut.text_value
    local.get $contents
    call $ut.write_file_bytes
    drop
  )

  (func $new_array (param $size i64) (param $fill i64) (result i64)
    (local $content i32) (local $end i32) (local $cursor i32)
    global.get $heap
    local.get $size
    i64.store
    global.get $heap
    i32.const 8
    i32.add
    local.tee $content
    local.get $size
    i32.wrap_i64
    i32.const 8
    i32.mul
    i32.add
    local.tee $end
    global.set $heap
    local.get $content
    local.set $cursor
    block $done
      loop $initialize
        local.get $cursor
        local.get $end
        i32.eq
        br_if $done
        local.get $cursor
        local.get $fill
        i64.store
        local.get $cursor
        i32.const 8
        i32.add
        local.set $cursor
        br $initialize
      end
    end
    local.get $content
    i64.extend_i32_u
  )
)
