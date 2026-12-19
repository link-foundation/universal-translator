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
