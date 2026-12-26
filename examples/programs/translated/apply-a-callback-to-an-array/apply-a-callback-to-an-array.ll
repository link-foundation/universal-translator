declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)
declare ptr @malloc(i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [4 x i8] c"tag\00"

define i64 @ut_fn_apply(i64 %ut_fn_env, i64 %ut_fn_arg) {
entry.0:
  %ut_fn_env.addr = alloca i64
  %ut_fn_arg.addr = alloca i64
  store i64 %ut_fn_env, ptr %ut_fn_env.addr
  store i64 %ut_fn_arg, ptr %ut_fn_arg.addr
  %t.1 = load i64, ptr %ut_fn_env.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  %t.4 = icmp ne i64 %t.3, 0
  br i1 %t.4, label %L1, label %next.1
next.1:
  %t.5 = load i64, ptr %ut_fn_env.addr
  %t.6 = load i64, ptr %ut_fn_arg.addr
  %t.7 = call i64 @ut_fn_eval0(i64 %t.5, i64 %t.6)
  ret i64 %t.7
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  ret i64 0
}

define i64 @ut_fn_make0() {
entry.0:
  %ut_fn_env.addr = alloca i64
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_fn_env.addr
  %t.2 = load i64, ptr %ut_fn_env.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 0)
  %t.5 = load i64, ptr %ut_fn_env.addr
  ret i64 %t.5
}

define i64 @ut_fn_eval0(i64 %ut_fn_env, i64 %value) {
entry.0:
  %ut_fn_env.addr = alloca i64
  %value.addr = alloca i64
  store i64 %ut_fn_env, ptr %ut_fn_env.addr
  store i64 %value, ptr %value.addr
  %t.1 = load i64, ptr %value.addr
  %t.2 = mul i64 %t.1, 3
  ret i64 %t.2
}

define void @apply_to_each(i64 %callback) {
entry.0:
  %callback.addr = alloca i64
  %values.addr = alloca ptr
  %index.addr = alloca i64
  %value.addr = alloca i64
  store i64 %callback, ptr %callback.addr
  %t.1 = call ptr @new_array(i64 3, i64 0)
  %t.2 = getelementptr i64, ptr %t.1, i64 0
  store i64 1, ptr %t.2
  %t.3 = getelementptr i64, ptr %t.1, i64 1
  store i64 2, ptr %t.3
  %t.4 = getelementptr i64, ptr %t.1, i64 2
  store i64 3, ptr %t.4
  store ptr %t.1, ptr %values.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.5 = load i64, ptr %index.addr
  %t.6 = load ptr, ptr %values.addr
  %t.7 = getelementptr i8, ptr %t.6, i64 -8
  %t.8 = load i64, ptr %t.7
  %t.9 = icmp sge i64 %t.5, %t.8
  br i1 %t.9, label %L2, label %next.1
next.1:
  %t.10 = load ptr, ptr %values.addr
  %t.11 = load i64, ptr %index.addr
  %t.12 = getelementptr i64, ptr %t.10, i64 %t.11
  %t.13 = load i64, ptr %t.12
  store i64 %t.13, ptr %value.addr
  %t.14 = load i64, ptr %callback.addr
  %t.15 = load i64, ptr %value.addr
  %t.16 = call i64 @ut_fn_apply(i64 %t.14, i64 %t.15)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.16)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.17 = load i64, ptr %index.addr
  %t.18 = add i64 %t.17, 1
  store i64 %t.18, ptr %index.addr
  br label %L1
L2:
  ret void
}

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_fn_make0()
  call void @apply_to_each(i64 %t.1)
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
