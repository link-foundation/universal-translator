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
