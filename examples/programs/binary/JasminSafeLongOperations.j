.class public JasminSafeLongOperations
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
  .limit stack 5
  .limit locals 1
  getstatic java/lang/System/out Ljava/io/PrintStream;
  ldc2_w 9007199254740990
  lconst_1
  ladd
  invokevirtual java/io/PrintStream/println(J)V
  getstatic java/lang/System/out Ljava/io/PrintStream;
  ldc2_w 9007199254740991
  lneg
  invokevirtual java/io/PrintStream/println(J)V
  getstatic java/lang/System/out Ljava/io/PrintStream;
  ldc2_w 3000000
  ldc2_w 3000000000
  lmul
  invokevirtual java/io/PrintStream/println(J)V
  getstatic java/lang/System/out Ljava/io/PrintStream;
  ldc2_w -9007199254740991
  ldc2_w 3
  ldiv
  invokevirtual java/io/PrintStream/println(J)V
  getstatic java/lang/System/out Ljava/io/PrintStream;
  ldc2_w -9007199254740991
  ldc2_w 3
  lrem
  invokevirtual java/io/PrintStream/println(J)V
  return
.end method
