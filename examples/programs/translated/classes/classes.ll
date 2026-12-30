declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [4 x i8] c"tag\00"
@text.1 = private unnamed_addr constant [7 x i8] c".value\00"
@text.2 = private unnamed_addr constant [15 x i8] c"missing method\00"

define i64 @ut_obj_new436f756e746572(i64 %value) {
entry.0:
  %value.addr = alloca i64
  %ut_obj_self.addr = alloca i64
  store i64 %value, ptr %value.addr
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_obj_self.addr
  %t.2 = load i64, ptr %ut_obj_self.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 0)
  %t.5 = load i64, ptr %ut_obj_self.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.1, i64 6)
  %t.7 = load i64, ptr %value.addr
  %t.8 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 %t.7)
  %t.9 = load i64, ptr %ut_obj_self.addr
  ret i64 %t.9
}

define i64 @ut_obj_body0v696e637265617365(i64 %ut_obj_self, i64 %amount) {
entry.0:
  %ut_obj_self.addr = alloca i64
  %amount.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  store i64 %amount, ptr %amount.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 6)
  %t.3 = load i64, ptr %ut_obj_self.addr
  %t.4 = call i64 @ut_host_text_value(ptr @text.1, i64 6)
  %t.5 = call i64 @ut_host_map_get(i64 %t.3, i64 %t.4)
  %t.6 = load i64, ptr %amount.addr
  %t.7 = add i64 %t.5, %t.6
  %t.8 = call i64 @ut_host_map_set(i64 %t.1, i64 %t.2, i64 %t.7)
  ret i64 0
}

define i64 @ut_obj_body0r72656164(i64 %ut_obj_self) {
entry.0:
  %ut_obj_self.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 6)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  ret i64 %t.3
}

define i64 @ut_obj_call696e637265617365(i64 %ut_obj_self, i64 %ut_obj_arg1) {
entry.0:
  %ut_obj_self.addr = alloca i64
  %ut_obj_arg1.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  store i64 %ut_obj_arg1, ptr %ut_obj_arg1.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  %t.4 = icmp ne i64 %t.3, 0
  br i1 %t.4, label %L1, label %next.1
next.1:
  %t.5 = load i64, ptr %ut_obj_self.addr
  %t.6 = load i64, ptr %ut_obj_arg1.addr
  %t.7 = call i64 @ut_obj_body0v696e637265617365(i64 %t.5, i64 %t.6)
  ret i64 %t.7
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  %t.8 = load i64, ptr %ut_obj_self.addr
  %t.9 = call i64 @ut_host_text_value(ptr @text.2, i64 14)
  %t.10 = call i64 @ut_host_map_get(i64 %t.8, i64 %t.9)
  ret i64 %t.10
}

define i64 @ut_obj_call72656164(i64 %ut_obj_self) {
entry.0:
  %ut_obj_self.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  %t.4 = icmp ne i64 %t.3, 0
  br i1 %t.4, label %L1, label %next.1
next.1:
  %t.5 = load i64, ptr %ut_obj_self.addr
  %t.6 = call i64 @ut_obj_body0r72656164(i64 %t.5)
  ret i64 %t.6
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  %t.7 = load i64, ptr %ut_obj_self.addr
  %t.8 = call i64 @ut_host_text_value(ptr @text.2, i64 14)
  %t.9 = call i64 @ut_host_map_get(i64 %t.7, i64 %t.8)
  ret i64 %t.9
}

define i32 @main() {
entry.0:
  %first.addr = alloca i64
  %second.addr = alloca i64
  %t.1 = call i64 @ut_obj_new436f756e746572(i64 3)
  store i64 %t.1, ptr %first.addr
  %t.2 = call i64 @ut_obj_new436f756e746572(i64 7)
  store i64 %t.2, ptr %second.addr
  %t.3 = load i64, ptr %first.addr
  %t.4 = call i64 @ut_obj_call696e637265617365(i64 %t.3, i64 2)
  %t.5 = load i64, ptr %first.addr
  %t.6 = call i64 @ut_obj_call72656164(i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.7 = load i64, ptr %second.addr
  %t.8 = call i64 @ut_obj_call72656164(i64 %t.7)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.8)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
