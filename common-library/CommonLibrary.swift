// Stream and file operations of the common library for Swift.

func printLine(_ text: String) {
    print(text)
}

func writeText(_ text: String) {
    print(text, terminator: "")
}

func writeInteger(_ integer: Int) {
    print(integer, terminator: "")
}

func endLine() {
    print("")
}

import Foundation

func utReadLine() -> String {
    var bytes: [UInt8] = []
    while true {
        let c = getchar()
        if c == EOF { break }
        if c == 10 {
            if bytes.last == 13 { bytes.removeLast() }
            break
        }
        bytes.append(UInt8(c))
    }
    return String(decoding: bytes, as: UTF8.self)
}

func utReadFileBytes(_ path: String) -> [Int] {
    let bytes = utTextData(path)
    return bytes.map { Int($0) }
}

func utWriteFileBytes(_ path: String, _ values: [Int]) {
    let bytes = Data(values.map { UInt8($0) })
    try! bytes.write(to: URL(fileURLWithPath: path))
}

func utReadCharacter() -> String {
    let lead = getchar()
    if lead == EOF { return "" }
    let width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4
    var bytes = [UInt8(lead)]
    for _ in 1..<width {
        let next = getchar()
        precondition(next != EOF, "Truncated UTF-8 character")
        bytes.append(UInt8(next))
    }
    return String(decoding: bytes, as: UTF8.self)
}

private func utTextData(_ path: String) -> Data {
    return try! Data(contentsOf: URL(fileURLWithPath: path))
}

func utReadFile(_ path: String) -> String {
    return String(decoding: utTextData(path), as: UTF8.self)
}

func utReadFileLines(_ path: String) -> [String] {
    // Split bytes because CRLF is one extended grapheme cluster in Swift.
    var result: [String] = []
    var line: [UInt8] = []
    for byte in utTextData(path) {
        if byte == 10 {
            if line.last == 13 { line.removeLast() }
            result.append(String(decoding: line, as: UTF8.self))
            line.removeAll(keepingCapacity: true)
        } else {
            line.append(byte)
        }
    }
    if !line.isEmpty { result.append(String(decoding: line, as: UTF8.self)) }
    return result
}

func utWriteFile(_ path: String, _ contents: String) {
    try! Data(contents.utf8).write(to: URL(fileURLWithPath: path))
}

func utAppendFile(_ path: String, _ contents: String) {
    let file = fopen(path, "ab")!
    let bytes = Array(contents.utf8)
    let written = bytes.withUnsafeBytes { buffer in
        bytes.isEmpty ? 0 : fwrite(buffer.baseAddress!, 1, bytes.count, file)
    }
    let closed = fclose(file)
    precondition(written == bytes.count && closed == 0)
}

func utProcessArguments(_ includeProgram: Bool) -> [String] {
    let args = CommandLine.arguments
    return includeProgram ? args : Array(args.dropFirst())
}

func utIsFile(_ path: String) -> Bool {
    var info = stat()
    return stat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFREG)
}

func utIsDirectory(_ path: String) -> Bool {
    var info = stat()
    return stat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFDIR)
}

func utIsSymlink(_ path: String) -> Bool {
    var info = stat()
    return lstat(path, &info) == 0 && (info.st_mode & mode_t(S_IFMT)) == mode_t(S_IFLNK)
}

func utListDirectory(_ path: String) -> [String] {
    let names = try! FileManager.default.contentsOfDirectory(atPath: path)
    return names.sorted { $0.utf8.lexicographicallyPrecedes($1.utf8) }
}

func utRealPath(_ path: String) -> String {
    let resolved = realpath(path, nil)!
    defer { free(resolved) }
    return String(cString: resolved)
}

func utFileSize(_ path: String) -> Int {
    var info = stat()
    let status = stat(path, &info)
    precondition(status == 0)
    return Int(info.st_size)
}

func utMakeDirectory(_ path: String) {
    let status = mkdir(path, 0o777)
    precondition(status == 0 || (errno == EEXIST && utIsDirectory(path)))
}

func utRemoveDirectory(_ path: String) {
    let status = rmdir(path)
    precondition(status == 0)
}

func utRemoveFile(_ path: String) {
    let status = unlink(path)
    precondition(status == 0)
}

func utRenamePath(_ path: String, _ destination: String) {
    let status = rename(path, destination)
    precondition(status == 0)
}

func utTryTruncateFile(_ path: String, _ size: Int) -> Bool {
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

private func utKey(_ key: String) -> String {
    var token = ""
    for byte in key.utf8 {
        let value = Int(byte)
        token += "\(value / 100)\(value / 10 % 10)\(value % 10)"
    }
    return token
}

func utMapCreate() -> UtMap { return UtMap() }
func utMapSet(_ items: UtMap, _ key: String, _ value: Any) {
    items.entries[utKey(key)] = (key, value)
}
func utMapHas(_ items: UtMap, _ key: String) -> Bool {
    return items.entries[utKey(key)] != nil
}
func utMapSize(_ items: UtMap) -> Int { return items.entries.count }
func utMapKeys(_ items: UtMap) -> [String] {
    var keys: [String] = []
    for token in items.entries.keys.sorted() {
        keys.append(items.entries[token]!.0)
    }
    return keys
}

final class UtSequence {
    var values: [Any] = []
}

func utStackCreate() -> UtSequence { return UtSequence() }
func utStackPush(_ items: UtSequence, _ value: Any) { items.values.append(value) }
func utStackSize(_ items: UtSequence) -> Int { return items.values.count }
func utQueueCreate() -> UtSequence { return UtSequence() }
func utQueueEnqueue(_ items: UtSequence, _ value: Any) { items.values.append(value) }
func utQueueSize(_ items: UtSequence) -> Int { return items.values.count }

func utMapGet(_ items: UtMap, _ key: String) -> Int { return items.entries[utKey(key)]!.1 as! Int }
func utMapGetReal(_ items: UtMap, _ key: String) -> Double { return items.entries[utKey(key)]!.1 as! Double }
func utMapGetText(_ items: UtMap, _ key: String) -> String { return items.entries[utKey(key)]!.1 as! String }
func utMapGetBoolean(_ items: UtMap, _ key: String) -> Bool { return items.entries[utKey(key)]!.1 as! Bool }

func utStackPeek(_ items: UtSequence) -> Int { return items.values.last! as! Int }
func utStackPeekReal(_ items: UtSequence) -> Double { return items.values.last! as! Double }
func utStackPeekText(_ items: UtSequence) -> String { return items.values.last! as! String }
func utStackPeekBoolean(_ items: UtSequence) -> Bool { return items.values.last! as! Bool }

func utStackPop(_ items: UtSequence) -> Int { return items.values.removeLast() as! Int }
func utStackPopReal(_ items: UtSequence) -> Double { return items.values.removeLast() as! Double }
func utStackPopText(_ items: UtSequence) -> String { return items.values.removeLast() as! String }
func utStackPopBoolean(_ items: UtSequence) -> Bool { return items.values.removeLast() as! Bool }

func utQueuePeek(_ items: UtSequence) -> Int { return items.values[0] as! Int }
func utQueuePeekReal(_ items: UtSequence) -> Double { return items.values[0] as! Double }
func utQueuePeekText(_ items: UtSequence) -> String { return items.values[0] as! String }
func utQueuePeekBoolean(_ items: UtSequence) -> Bool { return items.values[0] as! Bool }

func utQueueDequeue(_ items: UtSequence) -> Int { return items.values.remove(at: 0) as! Int }
func utQueueDequeueReal(_ items: UtSequence) -> Double { return items.values.remove(at: 0) as! Double }
func utQueueDequeueText(_ items: UtSequence) -> String { return items.values.remove(at: 0) as! String }
func utQueueDequeueBoolean(_ items: UtSequence) -> Bool { return items.values.remove(at: 0) as! Bool }
