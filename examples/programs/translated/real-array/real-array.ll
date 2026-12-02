declare i32 @printf(ptr, ...)
declare ptr @malloc(i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"

define i32 @main() {
entry.0:
  ; @types _ array<real>
  %measurements.addr = alloca ptr
  ; Real array values retain their fractional part when stored and read.
  %t.1 = call ptr @new_real_array(i64 2, double 0x0000000000000000)
  %t.2 = getelementptr double, ptr %t.1, i64 0
  store double 0x3FF0000000000000, ptr %t.2
  %t.3 = getelementptr double, ptr %t.1, i64 1
  store double 0x4004000000000000, ptr %t.3
  store ptr %t.1, ptr %measurements.addr
  %t.4 = load ptr, ptr %measurements.addr
  %t.5 = load ptr, ptr %measurements.addr
  %t.6 = getelementptr double, ptr %t.5, i64 0
  %t.7 = load double, ptr %t.6
  %t.8 = fadd double %t.7, 0x4006000000000000
  %t.9 = getelementptr double, ptr %t.4, i64 0
  store double %t.8, ptr %t.9
  %t.10 = load ptr, ptr %measurements.addr
  %t.11 = load ptr, ptr %measurements.addr
  %t.12 = getelementptr double, ptr %t.11, i64 1
  %t.13 = load double, ptr %t.12
  %t.14 = fsub double %t.13, 0x4045800000000000
  %t.15 = getelementptr double, ptr %t.10, i64 1
  store double %t.14, ptr %t.15
  %t.16 = load ptr, ptr %measurements.addr
  %t.17 = getelementptr i8, ptr %t.16, i64 -8
  %t.18 = load i64, ptr %t.17
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.18)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.19 = load ptr, ptr %measurements.addr
  %t.20 = getelementptr double, ptr %t.19, i64 0
  %t.21 = load double, ptr %t.20
  call void @ut_print_real(double %t.21)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.22 = load ptr, ptr %measurements.addr
  %t.23 = getelementptr double, ptr %t.22, i64 1
  %t.24 = load double, ptr %t.23
  call void @ut_print_real(double %t.24)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}

define private ptr @new_real_array(i64 %length, double %fill) {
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
  %address = getelementptr double, ptr %elements, i64 %index
  store double %fill, ptr %address
  %next = add i64 %index, 1
  br label %fill.test
fill.done:
  ret ptr %elements
}


@ut_real_str = private unnamed_addr constant [4 x i8] c"NaN\00", align 1
@stdout = external local_unnamed_addr global ptr, align 8
@ut_real_str.1 = private unnamed_addr constant [10 x i8] c"-Infinity\00", align 1
@ut_real_str.2 = private unnamed_addr constant [9 x i8] c"Infinity\00", align 1
@ut_real_str.3 = private unnamed_addr constant [3 x i8] c"-0\00", align 1
@ut_real_str.4 = private unnamed_addr constant [2 x i8] c"0\00", align 1
@ut_real_str.5 = private unnamed_addr constant [5 x i8] c"%.*e\00", align 1
@ut_real_str.6 = private unnamed_addr constant [8 x i8] c"%llue%d\00", align 1
@ut_real_str.7 = private unnamed_addr constant [5 x i8] c"%llu\00", align 1
@ut_real_str.8 = private unnamed_addr constant [5 x i8] c"e%+d\00", align 1
define private void @ut_print_real(double noundef %0) local_unnamed_addr {
  %2 = alloca [64 x i8], align 16
  %3 = alloca [24 x i8], align 16
  %4 = fcmp uno double %0, 0.000000e+00
  br i1 %4, label %5, label %8
5:
  %6 = load ptr, ptr @stdout, align 8
  %7 = tail call i32 @fputs(ptr noundef nonnull @ut_real_str, ptr noundef %6)
  br label %187
8:
  %9 = tail call double @llvm.fabs.f64(double %0)
  %10 = fcmp oeq double %9, 0x7FF0000000000000
  br i1 %10, label %11, label %16
11:
  %12 = fcmp olt double %0, 0.000000e+00
  %13 = select i1 %12, ptr @ut_real_str.1, ptr @ut_real_str.2
  %14 = load ptr, ptr @stdout, align 8
  %15 = tail call i32 @fputs(ptr noundef nonnull %13, ptr noundef %14)
  br label %187
16:
  %17 = fcmp oeq double %0, 0.000000e+00
  br i1 %17, label %18, label %24
18:
  %19 = bitcast double %0 to i64
  %20 = icmp slt i64 %19, 0
  %21 = select i1 %20, ptr @ut_real_str.3, ptr @ut_real_str.4
  %22 = load ptr, ptr @stdout, align 8
  %23 = tail call i32 @fputs(ptr noundef nonnull %21, ptr noundef %22)
  br label %187
24:
  %25 = fcmp olt double %0, 0.000000e+00
  %26 = fneg double %0
  %27 = select i1 %25, double %26, double %0
  br label %31
28:
  %29 = add nuw nsw i32 %32, 1
  %30 = icmp eq i32 %29, 18
  br i1 %30, label %99, label %31
31:
  %32 = phi i32 [ 1, %24 ], [ %29, %28 ]
  %33 = add nsw i32 %32, -1
  %34 = call i32 (ptr, i64, ptr, ...) @snprintf(ptr noundef nonnull dereferenceable(1) %2, i64 noundef 64, ptr noundef nonnull @ut_real_str.5, i32 noundef %33, double noundef %27)
  br label %35
35:
  %36 = phi ptr [ %2, %31 ], [ %46, %44 ]
  %37 = phi i64 [ 0, %31 ], [ %45, %44 ]
  %38 = load i8, ptr %36, align 1
  switch i8 %38, label %39 [
    i8 101, label %47
    i8 46, label %44
  ]
39:
  %40 = mul i64 %37, 10
  %41 = sext i8 %38 to i64
  %42 = add i64 %40, -48
  %43 = add i64 %42, %41
  br label %44
44:
  %45 = phi i64 [ %43, %39 ], [ %37, %35 ]
  %46 = getelementptr inbounds i8, ptr %36, i64 1
  br label %35
47:
  %48 = getelementptr inbounds i8, ptr %36, i64 2
  %49 = load i8, ptr %48, align 1
  %50 = icmp eq i8 %49, 0
  br i1 %50, label %51, label %62
51:
  %52 = phi i32 [ 0, %47 ], [ %69, %62 ]
  %53 = getelementptr inbounds i8, ptr %36, i64 1
  %54 = load i8, ptr %53, align 1
  %55 = icmp eq i8 %54, 45
  %56 = sub nsw i32 0, %52
  %57 = select i1 %55, i32 %56, i32 %52
  %58 = sub nsw i32 %57, %32
  %59 = add nsw i32 %58, 1
  %60 = call double @strtod(ptr nocapture noundef nonnull %2, ptr noundef null)
  %61 = fcmp oeq double %60, %27
  br i1 %61, label %99, label %73
62:
  %63 = phi i8 [ %71, %62 ], [ %49, %47 ]
  %64 = phi i32 [ %69, %62 ], [ 0, %47 ]
  %65 = phi ptr [ %70, %62 ], [ %48, %47 ]
  %66 = mul nsw i32 %64, 10
  %67 = sext i8 %63 to i32
  %68 = add i32 %66, -48
  %69 = add i32 %68, %67
  %70 = getelementptr inbounds i8, ptr %65, i64 1
  %71 = load i8, ptr %70, align 1
  %72 = icmp eq i8 %71, 0
  br i1 %72, label %51, label %62
73:
  %74 = fcmp olt double %60, %27
  %75 = select i1 %74, i64 1, i64 -1
  %76 = add i64 %75, %37
  %77 = fcmp ogt double %60, %27
  br i1 %77, label %78, label %93
78:
  %79 = icmp ugt i32 %32, 1
  br i1 %79, label %87, label %80
80:
  %81 = phi i64 [ 1, %78 ], [ %90, %87 ]
  %82 = icmp eq i64 %37, %81
  %83 = mul i64 %37, 10
  %84 = add i64 %83, -1
  %85 = select i1 %82, i64 %84, i64 %76
  %86 = select i1 %82, i32 %58, i32 %59
  br label %93
87:
  %88 = phi i32 [ %91, %87 ], [ 1, %78 ]
  %89 = phi i64 [ %90, %87 ], [ 1, %78 ]
  %90 = mul i64 %89, 10
  %91 = add nuw nsw i32 %88, 1
  %92 = icmp eq i32 %91, %32
  br i1 %92, label %80, label %87
93:
  %94 = phi i64 [ %85, %80 ], [ %76, %73 ]
  %95 = phi i32 [ %86, %80 ], [ %59, %73 ]
  %96 = call i32 (ptr, i64, ptr, ...) @snprintf(ptr noundef nonnull dereferenceable(1) %2, i64 noundef 64, ptr noundef nonnull @ut_real_str.6, i64 noundef %94, i32 noundef %95)
  %97 = call double @strtod(ptr nocapture noundef nonnull %2, ptr noundef null)
  %98 = fcmp oeq double %97, %27
  br i1 %98, label %99, label %28
99:
  %100 = phi i32 [ %59, %28 ], [ %59, %51 ], [ %95, %93 ]
  %101 = phi i64 [ %37, %28 ], [ %37, %51 ], [ %94, %93 ]
  %102 = urem i64 %101, 10
  %103 = icmp eq i64 %102, 0
  br i1 %103, label %104, label %111
104:
  %105 = phi i64 [ %107, %104 ], [ %101, %99 ]
  %106 = phi i32 [ %108, %104 ], [ %100, %99 ]
  %107 = udiv i64 %105, 10
  %108 = add nsw i32 %106, 1
  %109 = urem i64 %107, 10
  %110 = icmp eq i64 %109, 0
  br i1 %110, label %104, label %111
111:
  %112 = phi i32 [ %100, %99 ], [ %108, %104 ]
  %113 = phi i64 [ %101, %99 ], [ %107, %104 ]
  %114 = call i32 (ptr, i64, ptr, ...) @snprintf(ptr noundef nonnull dereferenceable(1) %3, i64 noundef 24, ptr noundef nonnull @ut_real_str.7, i64 noundef %113)
  %115 = add i32 %114, %112
  %116 = add nsw i32 %115, -1
  br i1 %25, label %117, label %119
117:
  %118 = getelementptr inbounds i8, ptr %2, i64 1
  store i8 45, ptr %2, align 16
  br label %119
119:
  %120 = phi ptr [ %118, %117 ], [ %2, %111 ]
  %121 = add i32 %115, -22
  %122 = icmp ult i32 %121, -27
  br i1 %122, label %123, label %143
123:
  %124 = load i8, ptr %3, align 16
  %125 = getelementptr inbounds i8, ptr %120, i64 1
  store i8 %124, ptr %120, align 1
  %126 = icmp sgt i32 %114, 1
  br i1 %126, label %127, label %136
127:
  %128 = getelementptr i8, ptr %120, i64 2
  store i8 46, ptr %125, align 1
  %129 = getelementptr inbounds i8, ptr %3, i64 1
  %130 = add nsw i32 %114, -1
  %131 = zext nneg i32 %130 to i64
  call void @llvm.memcpy.p0.p0.i64(ptr align 1 %128, ptr nonnull align 1 %129, i64 %131, i1 false)
  %132 = add nsw i32 %114, -2
  %133 = zext nneg i32 %132 to i64
  %134 = add nuw nsw i64 %133, 3
  %135 = getelementptr i8, ptr %120, i64 %134
  br label %136
136:
  %137 = phi ptr [ %125, %123 ], [ %135, %127 ]
  %138 = ptrtoint ptr %137 to i64
  %139 = ptrtoint ptr %2 to i64
  %140 = add i64 %139, 64
  %141 = sub i64 %140, %138
  %142 = call i32 (ptr, i64, ptr, ...) @snprintf(ptr noundef nonnull %137, i64 noundef %141, ptr noundef nonnull @ut_real_str.8, i32 noundef %116)
  br label %184
143:
  %144 = icmp slt i32 %115, 1
  br i1 %144, label %145, label %155
145:
  %146 = getelementptr inbounds i8, ptr %120, i64 1
  store i8 48, ptr %120, align 1
  %147 = getelementptr i8, ptr %120, i64 2
  store i8 46, ptr %146, align 1
  %148 = icmp slt i32 %115, 0
  br i1 %148, label %149, label %155
149:
  %150 = xor i32 %115, -1
  %151 = zext nneg i32 %150 to i64
  %152 = add nuw nsw i64 %151, 1
  call void @llvm.memset.p0.i64(ptr noundef nonnull align 1 dereferenceable(1) %147, i8 48, i64 %152, i1 false)
  %153 = add nuw nsw i64 %151, 3
  %154 = getelementptr i8, ptr %120, i64 %153
  br label %155
155:
  %156 = phi ptr [ %120, %143 ], [ %147, %145 ], [ %154, %149 ]
  %157 = tail call i32 @llvm.smax.i32(i32 %115, i32 %114)
  %158 = icmp sgt i32 %157, 0
  br i1 %158, label %159, label %163
159:
  %160 = zext i32 %115 to i64
  %161 = sext i32 %114 to i64
  %162 = zext nneg i32 %157 to i64
  br label %165
163:
  %164 = phi ptr [ %156, %155 ], [ %181, %179 ]
  store i8 0, ptr %164, align 1
  br label %184
165:
  %166 = phi i64 [ 0, %159 ], [ %182, %179 ]
  %167 = phi ptr [ %156, %159 ], [ %181, %179 ]
  %168 = icmp ne i64 %166, 0
  %169 = icmp eq i64 %166, %160
  %170 = select i1 %168, i1 %169, i1 false
  br i1 %170, label %171, label %173
171:
  %172 = getelementptr inbounds i8, ptr %167, i64 1
  store i8 46, ptr %167, align 1
  br label %173
173:
  %174 = phi ptr [ %172, %171 ], [ %167, %165 ]
  %175 = icmp slt i64 %166, %161
  br i1 %175, label %176, label %179
176:
  %177 = getelementptr inbounds [24 x i8], ptr %3, i64 0, i64 %166
  %178 = load i8, ptr %177, align 1
  br label %179
179:
  %180 = phi i8 [ %178, %176 ], [ 48, %173 ]
  %181 = getelementptr inbounds i8, ptr %174, i64 1
  store i8 %180, ptr %174, align 1
  %182 = add nuw nsw i64 %166, 1
  %183 = icmp eq i64 %182, %162
  br i1 %183, label %163, label %165
184:
  %185 = load ptr, ptr @stdout, align 8
  %186 = call i32 @fputs(ptr noundef nonnull %2, ptr noundef %185)
  br label %187
187:
  ret void
}
declare noundef i32 @fputs(ptr nocapture noundef readonly, ptr nocapture noundef) local_unnamed_addr
declare noundef i32 @snprintf(ptr noalias nocapture noundef writeonly, i64 noundef, ptr nocapture noundef readonly, ...) local_unnamed_addr
declare double @strtod(ptr noundef readonly, ptr nocapture noundef) local_unnamed_addr
define private double @ut_real_remainder(double noundef %0, double noundef %1) local_unnamed_addr {
  %3 = tail call double @llvm.fabs.f64(double %0)
  %4 = tail call double @llvm.fabs.f64(double %1)
  %5 = fcmp oeq double %3, 0x7FF0000000000000
  %6 = fcmp oeq double %1, 0.000000e+00
  %7 = or i1 %5, %6
  %8 = fcmp uno double %1, %0
  %9 = or i1 %8, %7
  br i1 %9, label %34, label %10
10:
  %11 = fcmp olt double %3, %4
  br i1 %11, label %34, label %12
12:
  %13 = fadd double %4, %4
  %14 = fcmp ugt double %13, %3
  br i1 %14, label %15, label %18
15:
  %16 = phi double [ %4, %12 ], [ %20, %18 ]
  %17 = fcmp ult double %16, %4
  br i1 %17, label %31, label %23
18:
  %19 = phi double [ %20, %18 ], [ %4, %12 ]
  %20 = fmul double %19, 2.000000e+00
  %21 = fadd double %20, %20
  %22 = fcmp ugt double %21, %3
  br i1 %22, label %15, label %18
23:
  %24 = phi double [ %29, %23 ], [ %16, %15 ]
  %25 = phi double [ %28, %23 ], [ %3, %15 ]
  %26 = fcmp ult double %25, %24
  %27 = select i1 %26, double 0.000000e+00, double %24
  %28 = fsub double %25, %27
  %29 = fmul double %24, 5.000000e-01
  %30 = fcmp ult double %29, %4
  br i1 %30, label %31, label %23
31:
  %32 = phi double [ %3, %15 ], [ %28, %23 ]
  %33 = tail call double @llvm.copysign.f64(double %32, double %0)
  br label %34
34:
  %35 = phi double [ %33, %31 ], [ 0x7FF8000000000000, %2 ], [ %0, %10 ]
  ret double %35
}
declare double @llvm.fabs.f64(double)
declare double @llvm.copysign.f64(double, double)
declare i32 @llvm.smax.i32(i32, i32)
declare void @llvm.memset.p0.i64(ptr nocapture writeonly, i8, i64, i1 immarg)
declare void @llvm.memcpy.p0.p0.i64(ptr noalias nocapture writeonly, ptr noalias nocapture readonly, i64, i1 immarg)
