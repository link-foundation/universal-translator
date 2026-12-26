declare i32 @printf(ptr, ...)
declare i64 @ut_host_map_create()
declare i64 @ut_host_map_get(i64, i64)
declare i64 @ut_host_map_set(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [4 x i8] c"tag\00"
@text.1 = private unnamed_addr constant [6 x i8] c".side\00"
@text.2 = private unnamed_addr constant [7 x i8] c".width\00"
@text.3 = private unnamed_addr constant [8 x i8] c".height\00"
@text.4 = private unnamed_addr constant [15 x i8] c"missing method\00"

define i64 @ut_obj_new537175617265(i64 %side) {
entry.0:
  %side.addr = alloca i64
  %ut_obj_self.addr = alloca i64
  store i64 %side, ptr %side.addr
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_obj_self.addr
  %t.2 = load i64, ptr %ut_obj_self.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 0)
  %t.5 = load i64, ptr %ut_obj_self.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.1, i64 5)
  %t.7 = load i64, ptr %side.addr
  %t.8 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 %t.7)
  %t.9 = load i64, ptr %ut_obj_self.addr
  ret i64 %t.9
}

define i64 @ut_obj_body0r61726561(i64 %ut_obj_self) {
entry.0:
  %ut_obj_self.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 5)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  %t.4 = load i64, ptr %ut_obj_self.addr
  %t.5 = call i64 @ut_host_text_value(ptr @text.1, i64 5)
  %t.6 = call i64 @ut_host_map_get(i64 %t.4, i64 %t.5)
  %t.7 = mul i64 %t.3, %t.6
  ret i64 %t.7
}

define i64 @ut_obj_new52656374616e676c65(i64 %width, i64 %height) {
entry.0:
  %width.addr = alloca i64
  %height.addr = alloca i64
  %ut_obj_self.addr = alloca i64
  store i64 %width, ptr %width.addr
  store i64 %height, ptr %height.addr
  %t.1 = call i64 @ut_host_map_create()
  store i64 %t.1, ptr %ut_obj_self.addr
  %t.2 = load i64, ptr %ut_obj_self.addr
  %t.3 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.4 = call i64 @ut_host_map_set(i64 %t.2, i64 %t.3, i64 1)
  %t.5 = load i64, ptr %ut_obj_self.addr
  %t.6 = call i64 @ut_host_text_value(ptr @text.2, i64 6)
  %t.7 = load i64, ptr %width.addr
  %t.8 = call i64 @ut_host_map_set(i64 %t.5, i64 %t.6, i64 %t.7)
  %t.9 = load i64, ptr %ut_obj_self.addr
  %t.10 = call i64 @ut_host_text_value(ptr @text.3, i64 7)
  %t.11 = load i64, ptr %height.addr
  %t.12 = call i64 @ut_host_map_set(i64 %t.9, i64 %t.10, i64 %t.11)
  %t.13 = load i64, ptr %ut_obj_self.addr
  ret i64 %t.13
}

define i64 @ut_obj_body1r61726561(i64 %ut_obj_self) {
entry.0:
  %ut_obj_self.addr = alloca i64
  store i64 %ut_obj_self, ptr %ut_obj_self.addr
  %t.1 = load i64, ptr %ut_obj_self.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.2, i64 6)
  %t.3 = call i64 @ut_host_map_get(i64 %t.1, i64 %t.2)
  %t.4 = load i64, ptr %ut_obj_self.addr
  %t.5 = call i64 @ut_host_text_value(ptr @text.3, i64 7)
  %t.6 = call i64 @ut_host_map_get(i64 %t.4, i64 %t.5)
  %t.7 = mul i64 %t.3, %t.6
  ret i64 %t.7
}

define i64 @ut_obj_call61726561(i64 %ut_obj_self) {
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
  %t.6 = call i64 @ut_obj_body0r61726561(i64 %t.5)
  ret i64 %t.6
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  %t.7 = load i64, ptr %ut_obj_self.addr
  %t.8 = call i64 @ut_host_text_value(ptr @text.0, i64 3)
  %t.9 = call i64 @ut_host_map_get(i64 %t.7, i64 %t.8)
  %t.10 = icmp ne i64 %t.9, 1
  br i1 %t.10, label %L3, label %next.3
next.3:
  %t.11 = load i64, ptr %ut_obj_self.addr
  %t.12 = call i64 @ut_obj_body1r61726561(i64 %t.11)
  ret i64 %t.12
dead.4:
  br label %L4
L3:
  br label %L4
L4:
  %t.13 = load i64, ptr %ut_obj_self.addr
  %t.14 = call i64 @ut_host_text_value(ptr @text.4, i64 14)
  %t.15 = call i64 @ut_host_map_get(i64 %t.13, i64 %t.14)
  ret i64 %t.15
}

define void @show_area(i64 %shape) {
entry.0:
  %shape.addr = alloca i64
  store i64 %shape, ptr %shape.addr
  %t.1 = load i64, ptr %shape.addr
  %t.2 = call i64 @ut_obj_call61726561(i64 %t.1)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret void
}

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_obj_new537175617265(i64 4)
  call void @show_area(i64 %t.1)
  %t.2 = call i64 @ut_obj_new52656374616e676c65(i64 4, i64 5)
  call void @show_area(i64 %t.2)
  ret i32 0
}
