declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [4 x i8] c"tag\00"
@text.1 = private unnamed_addr constant [2 x i8] c"0\00"
@text.2 = private unnamed_addr constant [2 x i8] c"1\00"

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

define i64 @ut_fn_make0(i64 %ut_fn_slot0, i64 %ut_fn_slot1) {
entry.0:
  %ut_fn_slot0.addr = alloca i64
  %ut_fn_slot1.addr = alloca i64
  %ut_fn_env.addr = alloca i64
  store i64 %ut_fn_slot0, ptr %ut_fn_slot0.addr
  store i64 %ut_fn_slot1, ptr %ut_fn_slot1.addr
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_fn_env.addr
  %t.2 = load i64, ptr %ut_fn_env.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 0)
  %t.5 = load i64, ptr %ut_fn_env.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.1, i64 1)
  %t.7 = load i64, ptr %ut_fn_slot0.addr
  %t.8 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 %t.7)
  %t.9 = load i64, ptr %ut_fn_env.addr
  %t.10 = call i64 @ut_host_text_value(ptr @text.2, i64 1)
  %t.11 = load i64, ptr %ut_fn_slot1.addr
  %t.12 = call i64 @ut_host_map_set(i64 %t.9, i64 %t.10, i64 %t.11)
  %t.13 = load i64, ptr %ut_fn_env.addr
  ret i64 %t.13
}

define i64 @ut_fn_eval0(i64 %ut_fn_env, i64 %value) {
entry.0:
  %ut_fn_env.addr = alloca i64
  %value.addr = alloca i64
  store i64 %ut_fn_env, ptr %ut_fn_env.addr
  store i64 %value, ptr %value.addr
  %t.1 = load i64, ptr %value.addr
  %t.2 = load i64, ptr %ut_fn_env.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.1, i64 1)
  %t.4 = call i64 @ut_host_map_get(i64 %t.2, i64 %t.3)
  %t.5 = load i64, ptr %ut_fn_env.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.2, i64 1)
  %t.7 = call i64 @ut_host_map_get(i64 %t.5, i64 %t.6)
  %t.8 = mul i64 %t.4, %t.7
  %t.9 = add i64 %t.1, %t.8
  ret i64 %t.9
}

define i64 @make_adder(i64 %offset) {
entry.0:
  %offset.addr = alloca i64
  %scale.addr = alloca i64
  %add.addr = alloca i64
  store i64 %offset, ptr %offset.addr
  store i64 2, ptr %scale.addr
  %t.1 = load i64, ptr %offset.addr
  %t.2 = load i64, ptr %scale.addr
  %t.3 = call i64 @ut_fn_make0(i64 %t.1, i64 %t.2)
  store i64 %t.3, ptr %add.addr
  %t.4 = load i64, ptr %add.addr
  ret i64 %t.4
}

define i32 @main() {
entry.0:
  %add_six.addr = alloca i64
  %add_ten.addr = alloca i64
  %t.1 = call i64 @make_adder(i64 3)
  store i64 %t.1, ptr %add_six.addr
  %t.2 = call i64 @make_adder(i64 5)
  store i64 %t.2, ptr %add_ten.addr
  %t.3 = load i64, ptr %add_six.addr
  %t.4 = call i64 @ut_fn_apply(i64 %t.3, i64 10)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.4)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.5 = load i64, ptr %add_ten.addr
  %t.6 = call i64 @ut_fn_apply(i64 %t.5, i64 10)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.7 = load i64, ptr %add_six.addr
  %t.8 = call i64 @ut_fn_apply(i64 %t.7, i64 20)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.8)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
