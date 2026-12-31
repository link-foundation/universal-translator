# nim check -d:before nim_width.nim reproduces the int64 vs int diagnostic.
proc first(n: int): int = n
when defined(before):
  echo first(4000000000000000)
else:
  echo first(system.int(4000000000000000))
