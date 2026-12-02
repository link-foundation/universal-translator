; Read and print one line supplied on standard input.

declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_read_line()

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"

define i32 @main() {
entry.0:
  ; @types _ text
  %line.addr = alloca i64
  %t.1 = call i64 @ut_host_read_line()
  store i64 %t.1, ptr %line.addr
  %t.2 = load i64, ptr %line.addr
  call void @ut_host_print_text_value(i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
