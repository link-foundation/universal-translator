import Foundation

private final class RandomReplay: @unchecked Sendable {
    private let bound: Int
    private let values: [Int]
    private let progress: FileHandle
    private let lock = NSLock()
    private var cursor = 0

    init() {
        let env = ProcessInfo.processInfo.environment
        bound = Int(env["UT_NATIVE_RANDOM_BOUND"]!)!
        values = env["UT_NATIVE_RANDOM_VALUES"]!.split(separator: ",").map { Int($0)! }
        progress = FileHandle(forWritingAtPath: env["UT_NATIVE_RANDOM_PROGRESS"]!)!
    }

    private func reject(_ event: String, _ detail: String) -> Never {
        progress.write(Data(event.utf8))
        FileHandle.standardError.write(Data((detail + "\n").utf8))
        exit(1)
    }

    func draw(_ limit: Int) -> Int {
        lock.lock()
        defer { lock.unlock() }
        if limit != bound {
            reject("B", "random draw bound differs from fixture")
        }
        if cursor == values.count {
            reject("E", "random draw after fixture exhaustion")
        }
        progress.write(Data("+".utf8))
        let value = values[cursor]
        cursor += 1
        return value
    }
}

private let randomReplay = RandomReplay()

func utHostRandomBelow(_ limit: Int) -> Int {
    return randomReplay.draw(limit)
}
