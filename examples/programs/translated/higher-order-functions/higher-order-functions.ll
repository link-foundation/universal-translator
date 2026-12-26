declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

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
  %t.8 = load i64, ptr %ut_fn_env.addr
  %t.9 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.10 = call i64 @ut_host_map_get(i64 %t.8, i64 %t.9)
  %t.11 = icmp ne i64 %t.10, 1
  br i1 %t.11, label %L3, label %next.3
next.3:
  %t.12 = load i64, ptr %ut_fn_arg.addr
  %t.13 = call i64 @double(i64 %t.12)
  ret i64 %t.13
dead.4:
  br label %L4
L3:
  br label %L4
L4:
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

define i64 @ut_fn_make1() {
entry.0:
  %ut_fn_env.addr = alloca i64
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_fn_env.addr
  %t.2 = load i64, ptr %ut_fn_env.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 1)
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
  %t.2 = add i64 %t.1, 3
  ret i64 %t.2
}

define i64 @double(i64 %value) {
entry.0:
  %value.addr = alloca i64
  store i64 %value, ptr %value.addr
  %t.1 = load i64, ptr %value.addr
  %t.2 = mul i64 %t.1, 2
  ret i64 %t.2
}

define i64 @apply_twice(i64 %callback, i64 %value) {
entry.0:
  %callback.addr = alloca i64
  %value.addr = alloca i64
  store i64 %callback, ptr %callback.addr
  store i64 %value, ptr %value.addr
  %t.1 = load i64, ptr %callback.addr
  %t.2 = load i64, ptr %callback.addr
  %t.3 = load i64, ptr %value.addr
  %t.4 = call i64 @ut_fn_apply(i64 %t.2, i64 %t.3)
  %t.5 = call i64 @ut_fn_apply(i64 %t.1, i64 %t.4)
  ret i64 %t.5
}

define i32 @main() {
entry.0:
  %operation.addr = alloca i64
  %t.1 = call i64 @ut_fn_make1()
  store i64 %t.1, ptr %operation.addr
  %t.2 = load i64, ptr %operation.addr
  %t.3 = call i64 @apply_twice(i64 %t.2, i64 7)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.3)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.4 = call i64 @ut_fn_make0()
  %t.5 = call i64 @apply_twice(i64 %t.4, i64 7)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
