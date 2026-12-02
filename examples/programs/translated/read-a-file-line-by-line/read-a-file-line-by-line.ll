; Print each line of a UTF-8 file.

declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare ptr @ut_host_read_file_lines(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [10 x i8] c"input.txt\00"

define i32 @main() {
entry.0:
  ; @types _ array<text> _ text
  %lines.addr = alloca ptr
  %index.addr = alloca i64
  %line.addr = alloca i64
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 9)
  %t.2 = call ptr @ut_host_read_file_lines(i64 %t.1)
  store ptr %t.2, ptr %lines.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.3 = load i64, ptr %index.addr
  %t.4 = load ptr, ptr %lines.addr
  %t.5 = getelementptr i8, ptr %t.4, i64 -8
  %t.6 = load i64, ptr %t.5
  %t.7 = icmp sge i64 %t.3, %t.6
  br i1 %t.7, label %L2, label %next.1
next.1:
  %t.8 = load ptr, ptr %lines.addr
  %t.9 = load i64, ptr %index.addr
  %t.10 = getelementptr i64, ptr %t.8, i64 %t.9
  %t.11 = load i64, ptr %t.10
  store i64 %t.11, ptr %line.addr
  %t.12 = load i64, ptr %line.addr
  call void @ut_host_print_text_value(i64 %t.12)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.13 = load i64, ptr %index.addr
  %t.14 = add i64 %t.13, 1
  store i64 %t.14, ptr %index.addr
  br label %L1
L2:
  ret i32 0
}
