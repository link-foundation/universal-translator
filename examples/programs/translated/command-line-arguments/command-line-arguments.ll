; Print each command-line argument in order.

declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare ptr @ut_host_process_arguments(i64)
declare void @ut_host_start(i32, ptr)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"

define i32 @main(i32 %argc, ptr %argv) {
entry.0:
  ; @types _ array<text> _ text
  %arguments_list.addr = alloca ptr
  %index.addr = alloca i64
  %argument.addr = alloca i64
  call void @ut_host_start(i32 %argc, ptr %argv)
  %t.1 = call ptr @ut_host_process_arguments(i64 0)
  store ptr %t.1, ptr %arguments_list.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.2 = load i64, ptr %index.addr
  %t.3 = load ptr, ptr %arguments_list.addr
  %t.4 = getelementptr i8, ptr %t.3, i64 -8
  %t.5 = load i64, ptr %t.4
  %t.6 = icmp sge i64 %t.2, %t.5
  br i1 %t.6, label %L2, label %next.1
next.1:
  %t.7 = load ptr, ptr %arguments_list.addr
  %t.8 = load i64, ptr %index.addr
  %t.9 = getelementptr i64, ptr %t.7, i64 %t.8
  %t.10 = load i64, ptr %t.9
  store i64 %t.10, ptr %argument.addr
  %t.11 = load i64, ptr %argument.addr
  call void @ut_host_print_text_value(i64 %t.11)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.12 = load i64, ptr %index.addr
  %t.13 = add i64 %t.12, 1
  store i64 %t.13, ptr %index.addr
  br label %L1
L2:
  ret i32 0
}
