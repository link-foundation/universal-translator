long count() {
    return 6 * 7
}

long double_() {
    return 2 * 11
}

Thread startCount() {
    return CommonLibrary.threadStart(this.&count)
}

long collect(Thread worker) {
    return CommonLibrary.threadJoin(worker)
}

Thread first = startCount()
Thread second = CommonLibrary.threadStart(this.&double_)
println(collect(first))
println(CommonLibrary.threadJoin(second))
