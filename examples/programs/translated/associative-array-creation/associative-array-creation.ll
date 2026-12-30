declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_map_size(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [5 x i8] c"blue\00"
@text.1 = private unnamed_addr constant [4 x i8] c"red\00"

define i32 @main() {
entry.0:
  %colors.addr = alloca i64
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %colors.addr
  %t.2 = load i64, ptr %colors.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 4)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 2)
  %t.5 = load i64, ptr %colors.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.1, i64 3)
  %t.7 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 1)
  %t.8 = load i64, ptr %colors.addr
  %t.9 = call i64 @ut_host_text_value(ptr @text.0, i64 4)
  %t.10 = call i64 @ut_host_map_set(i64 %t.8, i64 %t.9, i64 3)
  %t.11 = load i64, ptr %colors.addr
  %t.12 = call i64 @ut_host_map_size(i64 %t.11)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.12)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.13 = load i64, ptr %colors.addr
  %t.14 = call i64 @ut_host_text_value(ptr @text.0, i64 4)
  %t.15 = call i64 @ut_host_map_get(i64 %t.13, i64 %t.14)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.15)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
