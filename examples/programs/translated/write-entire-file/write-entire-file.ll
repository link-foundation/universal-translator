; Copy the entire input file to a new file without changing its bytes.

declare i32 @printf(ptr, ...)
declare i64 @ut_host_read_file(i64)
declare i64 @ut_host_text_value(ptr, i64)
declare i64 @ut_host_write_file(i64, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [10 x i8] c"input.txt\00"
@text.1 = private unnamed_addr constant [11 x i8] c"output.txt\00"

define i32 @main() {
entry.0:
  ; @types _ text
  %contents.addr = alloca i64
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 9)
  %t.2 = call i64 @ut_host_read_file(i64 %t.1)
  store i64 %t.2, ptr %contents.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.1, i64 10)
  %t.4 = load i64, ptr %contents.addr
  %t.5 = call i64 @ut_host_write_file(i64 %t.3, i64 %t.4)
  ret i32 0
}
