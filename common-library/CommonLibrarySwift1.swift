// Swift 1.2 free functions take positional arguments. Use the Darwin byte
// streams so reading one line never consumes the next one.
import Darwin
import Foundation

func utReadLine() -> String {
    var bytes: [CChar] = []
    var result = ""
    while true {
        let c = getchar()
        if c == 0 || c == 10 || c == EOF {
            if c == 10 && bytes.last == 13 { bytes.removeLast() }
            // Decode complete segments separately. A zero in the input is
            // data and must not truncate the remainder of the line.
            bytes.append(0)
            result += String.fromCString(bytes)!
            if c != 0 { return result }
            result += "\u{0}"
            bytes = []
        } else {
            bytes.append(Int8(bitPattern: UInt8(c)))
        }
    }
}

func utReadFileBytes(path: String) -> [Int] {
    let file = fopen(path, "rb")!
    var values: [Int] = []
    while true {
        let byte = fgetc(file)
        if byte == EOF { break }
        values.append(Int(byte))
    }
    let status = ferror(file)
    let closed = fclose(file)
    precondition(status == 0 && closed == 0)
    return values
}

func utWriteFileBytes(path: String, values: [Int]) {
    let file = fopen(path, "wb")!
    for byte in values {
        let written = fputc(Int32(UInt8(byte)), file)
        precondition(written != EOF)
    }
    let status = fclose(file)
    precondition(status == 0)
}

// Swift 1 has no String(decoding:as:). Decode each NUL-separated run so
// String.fromCString never consumes a zero byte as the end of the file.
private func utDecodeText(values: [Int]) -> String {
    var segment: [CChar] = []
    var result = ""
    for byte in values {
        if byte == 0 {
            segment.append(0)
            result += String.fromCString(segment)!
            result += "\u{0}"
            segment = []
        } else {
            segment.append(Int8(bitPattern: UInt8(byte)))
        }
    }
    segment.append(0)
    return result + String.fromCString(segment)!
}

func utReadCharacter() -> String {
    let lead = getchar()
    if lead == EOF { return "" }
    let width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4
    var bytes = [Int(lead)]
    for _ in 1..<width {
        let next = getchar()
        precondition(next != EOF)
        bytes.append(Int(next))
    }
    return utDecodeText(bytes)
}

func utReadFile(path: String) -> String {
    return utDecodeText(utReadFileBytes(path))
}

func utReadFileLines(path: String) -> [String] {
    var lines: [String] = []
    var line: [Int] = []
    for byte in utReadFileBytes(path) {
        if byte == 10 {
            if line.last == 13 { line.removeLast() }
            lines.append(utDecodeText(line))
            line = []
        } else {
            line.append(byte)
        }
    }
    if !line.isEmpty { lines.append(utDecodeText(line)) }
    return lines
}

func utWriteFile(path: String, contents: String) {
    utWriteFileBytes(path, map(contents.utf8) { Int($0) })
}

func utAppendFile(path: String, contents: String) {
    let file = fopen(path, "ab")!
    for byte in contents.utf8 {
        let written = fputc(Int32(byte), file)
        precondition(written != EOF)
    }
    let closed = fclose(file)
    precondition(closed == 0)
}

func utProcessArguments(includeProgram: Bool) -> [String] {
    let args = Process.arguments
    return includeProgram ? args : Array(dropFirst(args))
}

func utIsFile(path: String) -> Bool {
    var info = stat()
    return stat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFREG)
}

func utIsDirectory(path: String) -> Bool {
    var info = stat()
    return stat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFDIR)
}

func utIsSymlink(path: String) -> Bool {
    var info = stat()
    return lstat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFLNK)
}

func utListDirectory(path: String) -> [String] {
    let manager = NSFileManager.defaultManager()
    let names = manager.contentsOfDirectoryAtPath(path, error: nil) as! [String]
    return sorted(names) { lexicographicalCompare($0.utf8, $1.utf8) }
}

func utRealPath(path: String) -> String {
    let resolved = realpath(path, nil)
    let value = String.fromCString(resolved)!
    free(resolved)
    return value
}

func utFileSize(path: String) -> Int {
    var info = stat()
    let status = stat(path, &info)
    precondition(status == 0)
    return Int(info.st_size)
}

func utMakeDirectory(path: String) {
    let status = mkdir(path, 0o777)
    precondition(status == 0 || (errno == EEXIST && utIsDirectory(path)))
}

func utRemoveDirectory(path: String) {
    let status = rmdir(path)
    precondition(status == 0)
}

func utRemoveFile(path: String) {
    let status = unlink(path)
    precondition(status == 0)
}

func utRenamePath(path: String, destination: String) {
    let status = rename(path, destination)
    precondition(status == 0)
}

func utTryTruncateFile(path: String, size: Int) -> Bool {
    if size < 0 { return false }
    let fd = open(path, O_WRONLY | O_NONBLOCK)
    if fd < 0 { return false }
    var info = stat()
    let shortened = fstat(fd, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFREG)
        && size < info.st_size && ftruncate(fd, off_t(size)) == 0
    return close(fd) == 0 && shortened
}

// Index by encoded UTF-8 bytes so canonically equivalent keys stay distinct.
final class UtMap {
    var entries: [String: (String, Any)] = [:]
}

private func utKey(key: String) -> String {
    var token = ""
    for byte in key.utf8 {
        let value = Int(byte)
        token += "\(value / 100)\(value / 10 % 10)\(value % 10)"
    }
    return token
}

func utMapCreate() -> UtMap { return UtMap() }
func utMapSet(items: UtMap, key: String, value: Any) {
    items.entries[utKey(key)] = (key, value)
}
func utMapHas(items: UtMap, key: String) -> Bool {
    return items.entries[utKey(key)] != nil
}
func utMapSize(items: UtMap) -> Int { return items.entries.count }
func utMapKeys(items: UtMap) -> [String] {
    var keys: [String] = []
    for token in sorted(items.entries.keys) {
        keys.append(items.entries[token]!.0)
    }
    return keys
}

final class UtSequence {
    var values: [Any] = []
}

func utStackCreate() -> UtSequence { return UtSequence() }
func utStackPush(items: UtSequence, value: Any) { items.values.append(value) }
func utStackSize(items: UtSequence) -> Int { return items.values.count }
func utQueueCreate() -> UtSequence { return UtSequence() }
func utQueueEnqueue(items: UtSequence, value: Any) { items.values.append(value) }
func utQueueSize(items: UtSequence) -> Int { return items.values.count }

func utMapGet(items: UtMap, key: String) -> Int { return items.entries[utKey(key)]!.1 as! Int }
func utMapGetReal(items: UtMap, key: String) -> Double { return items.entries[utKey(key)]!.1 as! Double }
func utMapGetText(items: UtMap, key: String) -> String { return items.entries[utKey(key)]!.1 as! String }
func utMapGetBoolean(items: UtMap, key: String) -> Bool { return items.entries[utKey(key)]!.1 as! Bool }

func utStackPeek(items: UtSequence) -> Int { return items.values.last! as! Int }
func utStackPeekReal(items: UtSequence) -> Double { return items.values.last! as! Double }
func utStackPeekText(items: UtSequence) -> String { return items.values.last! as! String }
func utStackPeekBoolean(items: UtSequence) -> Bool { return items.values.last! as! Bool }

func utStackPop(items: UtSequence) -> Int { return items.values.removeLast() as! Int }
func utStackPopReal(items: UtSequence) -> Double { return items.values.removeLast() as! Double }
func utStackPopText(items: UtSequence) -> String { return items.values.removeLast() as! String }
func utStackPopBoolean(items: UtSequence) -> Bool { return items.values.removeLast() as! Bool }

func utQueuePeek(items: UtSequence) -> Int { return items.values[0] as! Int }
func utQueuePeekReal(items: UtSequence) -> Double { return items.values[0] as! Double }
func utQueuePeekText(items: UtSequence) -> String { return items.values[0] as! String }
func utQueuePeekBoolean(items: UtSequence) -> Bool { return items.values[0] as! Bool }

func utQueueDequeue(items: UtSequence) -> Int { return items.values.removeAtIndex(0) as! Int }
func utQueueDequeueReal(items: UtSequence) -> Double { return items.values.removeAtIndex(0) as! Double }
func utQueueDequeueText(items: UtSequence) -> String { return items.values.removeAtIndex(0) as! String }
func utQueueDequeueBoolean(items: UtSequence) -> Bool { return items.values.removeAtIndex(0) as! Bool }
