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
    let bytes = try! Data(contentsOf: URL(fileURLWithPath: path))
    return bytes.map { Int($0) }
}

func utWriteFileBytes(_ path: String, _ values: [Int]) {
    let bytes = Data(values.map { UInt8($0) })
    try! bytes.write(to: URL(fileURLWithPath: path))
}
