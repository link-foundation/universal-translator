# Standard-output and binary file operations of the common library for Nim.

proc printLine*(text: string) = echo text

proc writeText*(text: string) = stdout.write(text)

proc writeInteger*(integer: int) = stdout.write(integer)

proc endLine*() = echo ""

proc readLine*(): string =
  while not endOfFile(stdin):
    let ch = readChar(stdin)
    if ch == '\n':
      if result.len > 0 and result[^1] == '\r':
        result.setLen(result.len - 1)
      break
    result.add(ch)

proc readFileBytes*(path: string): seq[int] =
  let contents = readFile(path)
  result = newSeq[int](contents.len)
  for index, value in contents:
    result[index] = ord(value)

proc writeFileBytes*(path: string; contents: openArray[int]) =
  var encoded = newString(contents.len)
  for index, value in contents:
    if value < 0 or value > 255:
      raise newException(ValueError, "File bytes must be integers from 0 to 255")
    encoded[index] = chr(value)
  writeFile(path, encoded)
