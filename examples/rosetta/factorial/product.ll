@line_format = private constant [6 x i8] c"%lld\0A\00"
declare i32 @printf(ptr, ...)

define i64 @product_to(i64 %bound) {
entry:
  %bound.addr = alloca i64
  %factor.addr = alloca i64
  %product.addr = alloca i64
  store i64 %bound, ptr %bound.addr
  store i64 2, ptr %factor.addr
  store i64 1, ptr %product.addr
  br label %guard
guard:
  %factor = load i64, ptr %factor.addr
  %limit = load i64, ptr %bound.addr
  %finished = icmp sgt i64 %factor, %limit
  br i1 %finished, label %done, label %multiply
multiply:
  %product = load i64, ptr %product.addr
  %multiplier = load i64, ptr %factor.addr
  %next_product = mul i64 %product, %multiplier
  store i64 %next_product, ptr %product.addr
  %current_factor = load i64, ptr %factor.addr
  %next_factor = add i64 %current_factor, 1
  store i64 %next_factor, ptr %factor.addr
  br label %guard
done:
  %result = load i64, ptr %product.addr
  ret i64 %result
}

define i32 @main() {
entry:
  %value0 = call i64 @product_to(i64 0)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %value0)
  %value1 = call i64 @product_to(i64 1)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %value1)
  %value5 = call i64 @product_to(i64 5)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %value5)
  %value10 = call i64 @product_to(i64 10)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %value10)
  ret i32 0
}
