declare i32 @printf(ptr, ...)
declare i64 @ut_host_thread_join(i64)
declare i64 @ut_host_thread_start(i64, ptr)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"

define i64 @ut_worker_dispatch(i64 %ut_worker_tag) {
entry.0:
  %ut_worker_tag.addr = alloca i64
  store i64 %ut_worker_tag, ptr %ut_worker_tag.addr
  %t.1 = load i64, ptr %ut_worker_tag.addr
  %t.2 = icmp ne i64 %t.1, 0
  br i1 %t.2, label %L1, label %next.1
next.1:
  %t.3 = call i64 @count()
  ret i64 %t.3
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  %t.4 = load i64, ptr %ut_worker_tag.addr
  %t.5 = icmp ne i64 %t.4, 1
  br i1 %t.5, label %L3, label %next.3
next.3:
  %t.6 = call i64 @double()
  ret i64 %t.6
dead.4:
  br label %L4
L3:
  br label %L4
L4:
  ret i64 0
}

define i64 @count() {
entry.0:
  %t.1 = mul i64 6, 7
  ret i64 %t.1
}

define i64 @double() {
entry.0:
  %t.1 = mul i64 2, 11
  ret i64 %t.1
}

define i64 @start_count() {
entry.0:
  %t.1 = call i64 @ut_host_thread_start(i64 0, ptr @ut_worker_dispatch)
  ret i64 %t.1
}

define i64 @collect(i64 %worker) {
entry.0:
  %worker.addr = alloca i64
  store i64 %worker, ptr %worker.addr
  %t.1 = load i64, ptr %worker.addr
  %t.2 = call i64 @ut_host_thread_join(i64 %t.1)
  ret i64 %t.2
}

define i32 @main() {
entry.0:
  %first.addr = alloca i64
  %second.addr = alloca i64
  %t.1 = call i64 @start_count()
  store i64 %t.1, ptr %first.addr
  %t.2 = call i64 @ut_host_thread_start(i64 1, ptr @ut_worker_dispatch)
  store i64 %t.2, ptr %second.addr
  %t.3 = load i64, ptr %first.addr
  %t.4 = call i64 @collect(i64 %t.3)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.4)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.5 = load i64, ptr %second.addr
  %t.6 = call i64 @ut_host_thread_join(i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
