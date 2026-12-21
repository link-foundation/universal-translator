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
