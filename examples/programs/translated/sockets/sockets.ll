declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_tcp_accept(i64)
declare i64 @ut_host_tcp_close(i64)
declare i64 @ut_host_tcp_connect(i64, i64)
declare i64 @ut_host_tcp_listen(i64, i64)
declare i64 @ut_host_tcp_local_port(i64)
declare i64 @ut_host_tcp_receive(i64, i64)
declare i64 @ut_host_tcp_send(i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [10 x i8] c"127.0.0.1\00"
@text.1 = private unnamed_addr constant [4 x i8] c"h\C3\A9\00"
@text.2 = private unnamed_addr constant [5 x i8] c"okay\00"

define i64 @open_listener() {
entry.0:
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 9)
  %t.2 = call i64 @ut_host_tcp_listen(i64 %t.1, i64 0)
  ret i64 %t.2
}

define i64 @receive_message(i64 %stream, i64 %byte_count) {
entry.0:
  ; @types text _ _
  %stream.addr = alloca i64
  %byte_count.addr = alloca i64
  store i64 %stream, ptr %stream.addr
  store i64 %byte_count, ptr %byte_count.addr
  %t.1 = load i64, ptr %stream.addr
  %t.2 = load i64, ptr %byte_count.addr
  %t.3 = call i64 @ut_host_tcp_receive(i64 %t.1, i64 %t.2)
  ret i64 %t.3
}

define i64 @receive_request(i64 %stream) {
entry.0:
  ; @types text _
  %stream.addr = alloca i64
  store i64 %stream, ptr %stream.addr
  %t.1 = load i64, ptr %stream.addr
  %t.2 = call i64 @receive_message(i64 %t.1, i64 3)
  ret i64 %t.2
}

define void @disconnect(i64 %stream) {
entry.0:
  %stream.addr = alloca i64
  store i64 %stream, ptr %stream.addr
  %t.1 = load i64, ptr %stream.addr
  %t.2 = call i64 @ut_host_tcp_close(i64 %t.1)
  ret void
}

define i32 @main() {
entry.0:
  %listener.addr = alloca i64
  %port.addr = alloca i64
  %client.addr = alloca i64
  %server.addr = alloca i64
  %t.1 = call i64 @open_listener()
  store i64 %t.1, ptr %listener.addr
  %t.2 = load i64, ptr %listener.addr
  %t.3 = call i64 @ut_host_tcp_local_port(i64 %t.2)
  store i64 %t.3, ptr %port.addr
  %t.4 = call i64 @ut_host_text_value(ptr @text.0, i64 9)
  %t.5 = load i64, ptr %port.addr
  %t.6 = call i64 @ut_host_tcp_connect(i64 %t.4, i64 %t.5)
  store i64 %t.6, ptr %client.addr
  %t.7 = load i64, ptr %listener.addr
  %t.8 = call i64 @ut_host_tcp_accept(i64 %t.7)
  store i64 %t.8, ptr %server.addr
  %t.9 = load i64, ptr %client.addr
  %t.10 = call i64 @ut_host_text_value(ptr @text.1, i64 3)
  %t.11 = call i64 @ut_host_tcp_send(i64 %t.9, i64 %t.10)
  %t.12 = load i64, ptr %server.addr
  %t.13 = call i64 @receive_request(i64 %t.12)
  call void @ut_host_print_text_value(i64 %t.13)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.14 = load i64, ptr %server.addr
  %t.15 = call i64 @ut_host_text_value(ptr @text.2, i64 4)
  %t.16 = call i64 @ut_host_tcp_send(i64 %t.14, i64 %t.15)
  %t.17 = load i64, ptr %client.addr
  %t.18 = call i64 @ut_host_tcp_receive(i64 %t.17, i64 4)
  call void @ut_host_print_text_value(i64 %t.18)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.19 = load i64, ptr %server.addr
  call void @disconnect(i64 %t.19)
  %t.20 = load i64, ptr %client.addr
  %t.21 = call i64 @ut_host_tcp_close(i64 %t.20)
  %t.22 = load i64, ptr %listener.addr
  %t.23 = call i64 @ut_host_tcp_close(i64 %t.22)
  ret i32 0
}
