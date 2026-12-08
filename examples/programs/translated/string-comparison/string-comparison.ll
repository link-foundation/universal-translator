; Compare texts in Unicode scalar order

declare i32 @printf(ptr, ...)
declare i64 @ut_host_text_scalar_compare(i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [5 x i8] c"\F0\9F\98\80\00"
@text.1 = private unnamed_addr constant [4 x i8] c"\EE\80\80\00"
@text.2 = private unnamed_addr constant [4 x i8] c"cat\00"
@text.3 = private unnamed_addr constant [8 x i8] c"catalog\00"
@text.4 = private unnamed_addr constant [6 x i8] c"caf\C3\A9\00"
@text.5 = private unnamed_addr constant [3 x i8] c"\C3\A9\00"
@text.6 = private unnamed_addr constant [4 x i8] c"e\CC\81\00"

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 4)
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 3)
  %t.3 = call i64 @ut_host_text_scalar_compare(i64 %t.1, i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.3)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.4 = call i64 @ut_host_text_value(ptr @text.2, i64 3)
  %t.5 = call i64 @ut_host_text_value(ptr @text.3, i64 7)
  %t.6 = call i64 @ut_host_text_scalar_compare(i64 %t.4, i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.7 = call i64 @ut_host_text_value(ptr @text.4, i64 5)
  %t.8 = call i64 @ut_host_text_value(ptr @text.4, i64 5)
  %t.9 = call i64 @ut_host_text_scalar_compare(i64 %t.7, i64 %t.8)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.9)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.10 = call i64 @ut_host_text_value(ptr @text.5, i64 2)
  %t.11 = call i64 @ut_host_text_value(ptr @text.6, i64 3)
  %t.12 = call i64 @ut_host_text_scalar_compare(i64 %t.10, i64 %t.11)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.12)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
