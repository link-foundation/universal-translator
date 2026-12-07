.class public JasminLongRanges
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
  .limit stack 5
  .limit locals 13
  ldc2_w 7
  lstore_1
descending:
  lload_1
  ldc2_w -1
  lcmp
  ifle ascending_init
  lload_1
  lstore_3
  getstatic java/lang/System/out Ljava/io/PrintStream;
  lload_3
  invokevirtual java/io/PrintStream/println(J)V
  lload_1
  ldc2_w -2
  ladd
  lstore_1
  goto descending
ascending_init:
  ldc2_w -3
  lstore 5
ascending:
  lload 5
  lconst_1
  lcmp
  ifge limit_init
  lload 5
  lstore 7
  getstatic java/lang/System/out Ljava/io/PrintStream;
  lload 7
  invokevirtual java/io/PrintStream/println(J)V
  lload 5
  ldc2_w 3
  ladd
  lstore 5
  goto ascending
limit_init:
  ldc2_w 9007199254740990
  lstore 9
limit:
  lload 9
  ldc2_w 9007199254740991
  lcmp
  ifge done
  lload 9
  lstore 11
  getstatic java/lang/System/out Ljava/io/PrintStream;
  lload 11
  ldc2_w 0
  ladd
  invokevirtual java/io/PrintStream/println(J)V
  lload 9
  ldc2_w 9007199254740991
  ladd
  lstore 9
  goto limit
done:
  return
.end method
