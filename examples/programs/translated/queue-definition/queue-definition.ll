declare i32 @printf(ptr, ...)
declare i64 @ut_host_queue_create()
declare i64 @ut_host_queue_dequeue(i64)
declare i64 @ut_host_queue_enqueue(i64, i64)
declare i64 @ut_host_queue_peek(i64)
declare i64 @ut_host_queue_size(i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"

define i32 @main() {
entry.0:
  %queue.addr = alloca i64
  %t.1 = call i64 @ut_host_queue_create()
  store i64 %t.1, ptr %queue.addr
  %t.2 = load i64, ptr %queue.addr
  %t.3 = call i64 @ut_host_queue_enqueue(i64 %t.2, i64 1)
  %t.4 = load i64, ptr %queue.addr
  %t.5 = call i64 @ut_host_queue_enqueue(i64 %t.4, i64 2)
  %t.6 = load i64, ptr %queue.addr
  %t.7 = call i64 @ut_host_queue_peek(i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.7)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.8 = load i64, ptr %queue.addr
  %t.9 = call i64 @ut_host_queue_dequeue(i64 %t.8)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.9)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.10 = load i64, ptr %queue.addr
  %t.11 = call i64 @ut_host_queue_dequeue(i64 %t.10)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.11)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.12 = load i64, ptr %queue.addr
  %t.13 = call i64 @ut_host_queue_size(i64 %t.12)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.13)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
