import common_library

proc count(): int =
    return 6 * 7

proc double(): int =
    return 2 * 11

proc startCount(): UtThreadHandle =
    return threadStart(count)

proc collect(worker: UtThreadHandle): int =
    return threadJoin(worker)

let first = startCount()
let second = threadStart(double)
echo collect(first)
echo threadJoin(second)
