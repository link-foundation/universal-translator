declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare ptr @ut_host_map_keys(i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [4 x i8] c"red\00"
@text.1 = private unnamed_addr constant [5 x i8] c"blue\00"
@text.2 = private unnamed_addr constant [6 x i8] c"amber\00"
@text.3 = private unnamed_addr constant [2 x i8] c" \00"

define i32 @main() {
entry.0:
  ; @types _ _ array<text> _ text
  %colors.addr = alloca i64
  %keys.addr = alloca ptr
  %index.addr = alloca i64
  %key.addr = alloca i64
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %colors.addr
  %t.2 = load i64, ptr %colors.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 3)
  %t.5 = load i64, ptr %colors.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.1, i64 4)
  %t.7 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 2)
  %t.8 = load i64, ptr %colors.addr
  %t.9 = call i64 @ut_host_text_value(ptr @text.2, i64 5)
  %t.10 = call i64 @ut_host_map_set(i64 %t.8, i64 %t.9, i64 1)
  %t.11 = load i64, ptr %colors.addr
  %t.12 = call ptr @ut_host_map_keys(i64 %t.11)
  store ptr %t.12, ptr %keys.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.13 = load i64, ptr %index.addr
  %t.14 = load ptr, ptr %keys.addr
  %t.15 = getelementptr i8, ptr %t.14, i64 -8
  %t.16 = load i64, ptr %t.15
  %t.17 = icmp sge i64 %t.13, %t.16
  br i1 %t.17, label %L2, label %next.1
next.1:
  %t.18 = load ptr, ptr %keys.addr
  %t.19 = load i64, ptr %index.addr
  %t.20 = getelementptr i64, ptr %t.18, i64 %t.19
  %t.21 = load i64, ptr %t.20
  store i64 %t.21, ptr %key.addr
  %t.22 = load i64, ptr %key.addr
  call void @ut_host_print_text_value(i64 %t.22)
  call i32 (ptr, ...) @printf(ptr @text_format, ptr @text.3)
  %t.23 = load i64, ptr %colors.addr
  %t.24 = load i64, ptr %key.addr
  %t.25 = call i64 @ut_host_map_get(i64 %t.23, i64 %t.24)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.25)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.26 = load i64, ptr %index.addr
  %t.27 = add i64 %t.26, 1
  store i64 %t.27, ptr %index.addr
  br label %L1
L2:
  ret i32 0
}
