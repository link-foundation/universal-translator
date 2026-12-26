declare i32 @printf(ptr, ...)
declare i64 @ut_host_absolute_integer(i64)
declare i64 @ut_host_text_utf16_length(i64)
declare i64 @ut_host_text_value(ptr, i64)
declare ptr @malloc(i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [6 x i8] c"a\F0\9F\98\80\00"

define i32 @main() {
entry.0:
  ; @types _ _ _ text
  %signed_value.addr = alloca i64
  %items.addr = alloca ptr
  %text.addr = alloca i64
  ; Find an absolute value and count the elements of an array and a string.
  store i64 -4, ptr %signed_value.addr
  %t.1 = call ptr @new_array(i64 3, i64 0)
  %t.2 = getelementptr i64, ptr %t.1, i64 0
  store i64 1, ptr %t.2
  %t.3 = getelementptr i64, ptr %t.1, i64 1
  store i64 2, ptr %t.3
  %t.4 = getelementptr i64, ptr %t.1, i64 2
  store i64 3, ptr %t.4
  store ptr %t.1, ptr %items.addr
  %t.5 = call i64 @ut_host_text_value(ptr @text.0, i64 5)
  store i64 %t.5, ptr %text.addr
  %t.6 = load i64, ptr %signed_value.addr
  %t.7 = call i64 @ut_host_absolute_integer(i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.7)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.8 = load ptr, ptr %items.addr
  %t.9 = getelementptr i8, ptr %t.8, i64 -8
  %t.10 = load i64, ptr %t.9
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.10)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.11 = load i64, ptr %text.addr
  %t.12 = call i64 @ut_host_text_utf16_length(i64 %t.11)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.12)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}

define private ptr @new_array(i64 %length, i64 %fill) {
entry.0:
  %bytes = shl i64 %length, 3
  %size = add i64 %bytes, 8
  %block = call ptr @malloc(i64 %size)
  store i64 %length, ptr %block
  %elements = getelementptr i64, ptr %block, i64 1
  br label %fill.test
fill.test:
  %index = phi i64 [ 0, %entry.0 ], [ %next, %fill.body ]
  %more = icmp slt i64 %index, %length
  br i1 %more, label %fill.body, label %fill.done
fill.body:
  %address = getelementptr i64, ptr %elements, i64 %index
  store i64 %fill, ptr %address
  %next = add i64 %index, 1
  br label %fill.test
fill.done:
  ret ptr %elements
}
