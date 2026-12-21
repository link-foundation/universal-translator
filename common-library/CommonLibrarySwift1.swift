// Swift 1.2 free functions take positional arguments. Use the Darwin byte
// streams so reading one line never consumes the next one.
import Darwin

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
