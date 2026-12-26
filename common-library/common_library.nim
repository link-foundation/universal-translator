# Standard streams, arguments and files for Nim.
import std/[algorithm, os, unicode]
when defined(posix):
  from std/posix import nil

proc printLine*(text: string) = echo text

proc writeText*(text: string) = stdout.write(text)

proc writeInteger*(integer: int) = stdout.write(integer)

proc endLine*() = echo ""

proc processArguments*(includeProgram: bool): seq[string] =
  if includeProgram:
    result.add(paramStr(0))
  result.add(commandLineParams())

proc checkUtf8(text: string) =
  if validateUtf8(text) != -1:
    raise newException(ValueError, "Invalid UTF-8")
  # Nim 1.6 checks continuation bytes but accepts surrogates, overlong
  # three/four-byte encodings and values above the Unicode range.
  var i = 0
  while i < text.len:
    let width = runeLenAt(text, i)
    if width >= 3:
      let value = int(runeAt(text, i))
      if (width == 3 and value < 0x800) or (width == 4 and value < 0x10000) or
          value in 0xD800..0xDFFF or value > 0x10FFFF:
        raise newException(ValueError, "Invalid Unicode scalar")
    i += width

proc readCharacter*(): string =
  # Keep both input operations on the same buffered stream.
  if endOfFile(stdin): return ""
  result.add(readChar(stdin))
  let width = runeLenAt(result, 0)
  if width > 4:
    raise newException(ValueError, "Invalid UTF-8 character")
  while result.len < width:
    if endOfFile(stdin):
      raise newException(ValueError, "Truncated UTF-8 character")
    result.add(readChar(stdin))
  checkUtf8(result)

proc readLine*(): string =
  while not endOfFile(stdin):
    let ch = readChar(stdin)
    if ch == '\n':
      if result.len > 0 and result[^1] == '\r':
        result.setLen(result.len - 1)
      break
    result.add(ch)
  checkUtf8(result)

# Avoid collisions with system.readFile and system.writeFile.
proc utReadFile*(path: string): string =
  result = system.readFile(path)
  checkUtf8(result)

proc readFileLines*(path: string): seq[string] =
  let text = utReadFile(path)
  var start = 0
  for i, unit in text:
    if unit == '\n':
      let past = if i > start and text[i-1] == '\r': i-1 else: i
      result.add(text[start ..< past])
      start = i+1
  if start < text.len:
    result.add(text[start .. ^1])

proc utWriteFile*(path, contents: string) = system.writeFile(path, contents)

proc appendFile*(path, contents: string) =
  let file = open(path, fmAppend)
  defer: file.close()
  file.write(contents)

proc isFile*(path: string): bool = fileExists(path)
proc isDirectory*(path: string): bool = dirExists(path)
proc isSymlink*(path: string): bool = symlinkExists(path)
proc fileSize*(path: string): int = int(getFileSize(path))
proc makeDirectory*(path: string) = discard existsOrCreateDir(path)

proc realPath*(path: string): string =
  result = expandFilename(path)
  checkUtf8(result)

proc listDirectory*(path: string): seq[string] =
  for _, name in walkDir(path, relative = true, checkDir = true):
    checkUtf8(name)
    result.add(name)
  result.sort()

when defined(posix):
  proc renameEntry(path, destination: cstring): cint {.importc: "rename", header: "<stdio.h>".}

  proc renamePath*(path, destination: string) =
    if renameEntry(path.cstring, destination.cstring) != 0:
      raiseOSError(osLastError(), path)

  proc removeFile*(path: string) =
    if posix.unlink(path.cstring) != 0:
      raiseOSError(osLastError(), path)

  proc removeDirectory*(path: string) =
    # os.removeDir deletes a whole tree. Only an empty directory may be removed.
    if posix.rmdir(path.cstring) != 0:
      raiseOSError(osLastError(), path)

  proc tryTruncateFile*(path: string; size: int): bool =
    if size < 0 or size > 9007199254740991: return false
    let fd = posix.open(path.cstring, posix.O_WRONLY or posix.O_NONBLOCK)
    if fd < 0: return false
    defer: discard posix.close(fd)
    var info: posix.Stat
    return posix.fstat(fd, info) == 0 and posix.S_ISREG(info.st_mode) and
      posix.Off(size) < info.st_size and posix.ftruncate(fd, posix.Off(size)) == 0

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

import std/[deques, tables]

type
  UtKind = enum utInteger, utText, utBoolean, utReal
  UtItem = object
    case kind: UtKind
    of utInteger: integerValue: int
    of utText: textValue: string
    of utBoolean: booleanValue: bool
    of utReal: realValue: float
  UtMap* = ref object
    values: Table[string, UtItem]
  UtSequence* = ref object
    values: Deque[UtItem]

proc scalar(item: int): UtItem = UtItem(kind: utInteger, integerValue: item)
proc scalar(item: string): UtItem = UtItem(kind: utText, textValue: item)
proc scalar(item: bool): UtItem = UtItem(kind: utBoolean, booleanValue: item)
proc scalar(item: float): UtItem = UtItem(kind: utReal, realValue: item)

proc mapCreate*(): UtMap = UtMap(values: initTable[string, UtItem]())
proc mapSet*[T](items: UtMap; key: string; item: T) =
  items.values[key] = scalar(item)
proc mapHas*(items: UtMap; key: string): bool = items.values.hasKey(key)
proc mapSize*(items: UtMap): int = items.values.len
proc mapKeys*(items: UtMap): seq[string] =
  for key in items.values.keys: result.add(key)
  result.sort()

proc stackCreate*(): UtSequence = UtSequence(values: initDeque[UtItem]())
proc stackPush*[T](items: UtSequence; item: T) = items.values.addLast(scalar(item))
proc stackSize*(items: UtSequence): int = items.values.len
proc queueCreate*(): UtSequence = stackCreate()
proc queueEnqueue*[T](items: UtSequence; item: T) = stackPush(items, item)
proc queueSize*(items: UtSequence): int = items.values.len

proc mapGet*(items: UtMap; key: string): int =
  items.values[key].integerValue
proc mapGetText*(items: UtMap; key: string): string =
  items.values[key].textValue
proc mapGetReal*(items: UtMap; key: string): float =
  items.values[key].realValue
proc mapGetBoolean*(items: UtMap; key: string): bool =
  items.values[key].booleanValue

proc stackPeek*(items: UtSequence): int =
  items.values.peekLast().integerValue
proc stackPeekText*(items: UtSequence): string =
  items.values.peekLast().textValue
proc stackPeekReal*(items: UtSequence): float =
  items.values.peekLast().realValue
proc stackPeekBoolean*(items: UtSequence): bool =
  items.values.peekLast().booleanValue

proc stackPop*(items: UtSequence): int =
  items.values.popLast().integerValue
proc stackPopText*(items: UtSequence): string =
  items.values.popLast().textValue
proc stackPopReal*(items: UtSequence): float =
  items.values.popLast().realValue
proc stackPopBoolean*(items: UtSequence): bool =
  items.values.popLast().booleanValue

proc queuePeek*(items: UtSequence): int =
  items.values.peekFirst().integerValue
proc queuePeekText*(items: UtSequence): string =
  items.values.peekFirst().textValue
proc queuePeekReal*(items: UtSequence): float =
  items.values.peekFirst().realValue
proc queuePeekBoolean*(items: UtSequence): bool =
  items.values.peekFirst().booleanValue

proc queueDequeue*(items: UtSequence): int =
  items.values.popFirst().integerValue
proc queueDequeueText*(items: UtSequence): string =
  items.values.popFirst().textValue
proc queueDequeueReal*(items: UtSequence): float =
  items.values.popFirst().realValue
proc queueDequeueBoolean*(items: UtSequence): bool =
  items.values.popFirst().booleanValue

proc utObjectDiscard*(value: int) = discard value
